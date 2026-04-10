require('dotenv').config();
const mongoose = require('mongoose');
const Lead = require('../models/Lead');

const snapshotLead = (lead) => ({
  stage: String(lead.stage || ''),
  stageOrder: Number(lead.stageOrder || 0),
  status: String(lead.status || ''),
  pipelineStage: String(lead.pipelineStage || ''),
  currentStage: String(lead.currentStage || ''),
  nextFollowUpAt: lead.nextFollowUpAt ? new Date(lead.nextFollowUpAt).toISOString() : '',
  nextFollowupAt: lead.nextFollowupAt ? new Date(lead.nextFollowupAt).toISOString() : '',
  lastFollowUpAt: lead.lastFollowUpAt ? new Date(lead.lastFollowUpAt).toISOString() : '',
  lastActivityAt: lead.lastActivityAt ? new Date(lead.lastActivityAt).toISOString() : '',
  isHot: Boolean(lead.isHot),
  isConverted: Boolean(lead.isConverted),
  isLost: Boolean(lead.isLost),
});

async function main() {
  if (!process.env.MONGO_URI) {
    throw new Error('MONGO_URI is required');
  }

  await mongoose.connect(process.env.MONGO_URI);

  const cursor = Lead.find({ deletedAt: null }).cursor();
  let scanned = 0;
  let updated = 0;

  for await (const lead of cursor) {
    scanned += 1;
    const before = snapshotLead(lead);
    const canonicalStage = lead.stage || lead.status || lead.pipelineStage || lead.currentStage || 'new';
    const requiresSync =
      before.stage !== String(canonicalStage) ||
      before.status !== String(canonicalStage) ||
      before.pipelineStage !== String(canonicalStage) ||
      before.currentStage !== String(canonicalStage) ||
      !before.nextFollowUpAt ||
      !before.lastActivityAt;

    if (!requiresSync) {
      continue;
    }

    lead.stage = canonicalStage;
    lead.status = canonicalStage;
    lead.pipelineStage = canonicalStage;
    lead.currentStage = canonicalStage;
    await lead.save();

    const after = snapshotLead(lead);
    if (JSON.stringify(before) !== JSON.stringify(after)) {
      updated += 1;
    }
  }

  process.stdout.write(
    `${JSON.stringify(
      {
        scanned,
        updated,
      },
      null,
      2
    )}\n`
  );
}

main()
  .catch((error) => {
    process.stderr.write(`${error?.stack || error?.message || String(error)}\n`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
