#!/usr/bin/env node
import {
  parseArgs,
  requestJson,
  writeJsonFile,
  getLatestStableTag,
  getStableTags,
  resolveGitRefToSha,
} from './utils.mjs';

const args = parseArgs();

const rollbackTarget = String(
  args.target || process.env.ROLLBACK_TARGET || 'latest-stable'
).trim();
const artifactPath = String(args.artifact || process.env.ROLLBACK_ARTIFACT_PATH || '').trim();
const vercelToken = String(process.env.VERCEL_TOKEN || '').trim();
const vercelProjectId = String(process.env.VERCEL_PROJECT_ID || '').trim();
const vercelOrgId = String(process.env.VERCEL_ORG_ID || '').trim();
const renderDeployHook = String(process.env.RENDER_PRODUCTION_DEPLOY_HOOK || '').trim();
const frontendProductionUrl = String(process.env.FRONTEND_PRODUCTION_URL || '').replace(/\/+$/, '');
const backendProductionUrl = String(process.env.BACKEND_PRODUCTION_URL || '').replace(/\/+$/, '');

const resolveRollbackSha = () => {
  if (rollbackTarget === 'previous-stable') {
    const stableTags = getStableTags();
    if (stableTags.length < 2) {
      throw new Error(
        'At least two prod-* stable tags are required for previous-stable rollback.'
      );
    }

    return {
      targetRef: stableTags[1],
      targetSha: resolveGitRefToSha(stableTags[1]),
    };
  }

  if (rollbackTarget === 'latest-stable') {
    const latestStableTag = getLatestStableTag();
    if (!latestStableTag) {
      throw new Error('No prod-* stable tag exists yet. Automatic rollback target is undefined.');
    }

    return {
      targetRef: latestStableTag,
      targetSha: resolveGitRefToSha(latestStableTag),
    };
  }

  return {
    targetRef: rollbackTarget,
    targetSha: resolveGitRefToSha(rollbackTarget),
  };
};

const withTeamId = (url) => {
  const parsedUrl = new URL(url);
  parsedUrl.searchParams.set('teamId', vercelOrgId);
  return parsedUrl.toString();
};

const findVercelDeploymentForSha = async (sha) => {
  const deploymentListUrl = withTeamId(
    `https://api.vercel.com/v6/deployments?projectId=${encodeURIComponent(
      vercelProjectId
    )}&target=production&limit=50`
  );
  const deploymentListResponse = await requestJson(deploymentListUrl, {
    headers: {
      Authorization: `Bearer ${vercelToken}`,
      Accept: 'application/json',
    },
  });

  if (!deploymentListResponse.ok) {
    throw new Error(
      `Unable to query Vercel deployments: ${deploymentListResponse.status} ${deploymentListResponse.statusText}`
    );
  }

  const deployments = Array.isArray(deploymentListResponse.body?.deployments)
    ? deploymentListResponse.body.deployments
    : [];

  return (
    deployments.find(
      (deployment) =>
        deployment.state === 'READY' &&
        String(deployment.meta?.githubCommitSha || '') === sha
    ) || null
  );
};

const rollbackFrontend = async (targetSha) => {
  if (!vercelToken || !vercelProjectId || !vercelOrgId) {
    return {
      skipped: true,
      reason: 'Missing Vercel rollback credentials.',
    };
  }

  const deployment = await findVercelDeploymentForSha(targetSha);
  if (!deployment?.uid && !deployment?.id) {
    return {
      skipped: true,
      reason: `No READY production Vercel deployment matched ${targetSha}.`,
    };
  }

  const deploymentId = deployment.uid || deployment.id;
  const rollbackUrl = withTeamId(
    `https://api.vercel.com/v1/projects/${encodeURIComponent(
      vercelProjectId
    )}/rollback/${encodeURIComponent(deploymentId)}?description=${encodeURIComponent(
      `Automated rollback to ${targetSha}`
    )}`
  );
  const rollbackResponse = await requestJson(rollbackUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${vercelToken}`,
      Accept: 'application/json',
    },
  });

  if (!rollbackResponse.ok) {
    throw new Error(
      `Vercel rollback failed with ${rollbackResponse.status} ${rollbackResponse.statusText}`
    );
  }

  return {
    skipped: false,
    deploymentId,
    deploymentUrl: deployment.url ? `https://${deployment.url}` : null,
  };
};

const rollbackBackend = async (targetSha) => {
  if (!renderDeployHook) {
    return {
      skipped: true,
      reason: 'Missing RENDER_PRODUCTION_DEPLOY_HOOK.',
    };
  }

  const separator = renderDeployHook.includes('?') ? '&' : '?';
  const deployUrl = `${renderDeployHook}${separator}ref=${encodeURIComponent(targetSha)}`;
  const response = await fetch(deployUrl, {
    method: 'POST',
  });

  if (!response.ok) {
    throw new Error(`Render rollback deploy hook failed with ${response.status} ${response.statusText}`);
  }

  return {
    skipped: false,
    deployUrl,
  };
};

try {
  const { targetRef, targetSha } = resolveRollbackSha();
  const frontendRollback = await rollbackFrontend(targetSha);
  const backendRollback = await rollbackBackend(targetSha);

  const payload = {
    status: 'PASS',
    rollbackTarget: targetRef,
    rollbackSha: targetSha,
    frontendRollback,
    backendRollback,
    verification: {
      frontendHealthUrl: frontendProductionUrl
        ? `${frontendProductionUrl}/api/release/health`
        : '',
      backendHealthUrl: backendProductionUrl ? `${backendProductionUrl}/health` : '',
    },
  };

  writeJsonFile(artifactPath, payload);
  console.log(JSON.stringify(payload, null, 2));
} catch (error) {
  const payload = {
    status: 'FAIL',
    rollbackTarget,
    message: error.message,
  };
  writeJsonFile(artifactPath, payload);
  console.error(JSON.stringify(payload, null, 2));
  process.exit(1);
}
