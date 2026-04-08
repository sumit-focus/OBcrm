'use client';

import { GripVertical, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

type StageDefinition = {
  key?: string;
  label: string;
  actions?: string[];
  notificationTemplate?: string;
  autoFollowUpHours?: number;
};

const createBlankStage = (): StageDefinition => ({
  label: '',
  actions: [],
  notificationTemplate: '',
  autoFollowUpHours: 0,
});

const reorderItems = <T,>(items: T[], fromIndex: number, toIndex: number): T[] => {
  const copy = [...items];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
};

export default function WorkflowStageBuilder({
  title,
  description,
  stages,
  onChange,
}: {
  title: string;
  description: string;
  stages: StageDefinition[];
  onChange: (nextStages: StageDefinition[]) => void;
}) {
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);

  const updateStage = (index: number, patch: Partial<StageDefinition>) => {
    onChange(
      stages.map((stage, stageIndex) =>
        stageIndex === index
          ? {
              ...stage,
              ...patch,
            }
          : stage
      )
    );
  };

  return (
    <div className="rounded-3xl border border-slate-200 bg-slate-50 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-900">{title}</p>
          <p className="mt-1 text-sm text-slate-500">{description}</p>
        </div>
        <button
          type="button"
          onClick={() => onChange([...(stages || []), createBlankStage()])}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
        >
          <Plus className="h-4 w-4" />
          Add stage
        </button>
      </div>

      <div className="mt-4 space-y-3">
        {(stages || []).map((stage, index) => (
          <div
            key={`${stage.key || stage.label || 'stage'}-${index}`}
            draggable
            onDragStart={() => setDraggingIndex(index)}
            onDragOver={(event) => event.preventDefault()}
            onDrop={() => {
              if (draggingIndex === null || draggingIndex === index) {
                setDraggingIndex(null);
                return;
              }

              onChange(reorderItems(stages, draggingIndex, index));
              setDraggingIndex(null);
            }}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="cursor-grab rounded-xl bg-slate-100 p-2 text-slate-500">
                  <GripVertical className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                    Stage {index + 1}
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    Drag to reorder runtime stage progression.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onChange(stages.filter((_, stageIndex) => stageIndex !== index))}
                className="rounded-xl border border-slate-200 bg-white p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid gap-4 xl:grid-cols-[1.2fr_1fr_180px]">
              <label className="block space-y-2">
                <span className="text-sm font-semibold text-slate-700">Stage label</span>
                <input
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-teal-500 focus:bg-white"
                  value={stage.label || ''}
                  onChange={(event) => updateStage(index, { label: event.target.value })}
                />
              </label>
              <label className="block space-y-2">
                <span className="text-sm font-semibold text-slate-700">Notification template</span>
                <input
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-teal-500 focus:bg-white"
                  value={stage.notificationTemplate || ''}
                  onChange={(event) =>
                    updateStage(index, { notificationTemplate: event.target.value })
                  }
                  placeholder="Optional"
                />
              </label>
              <label className="block space-y-2">
                <span className="text-sm font-semibold text-slate-700">Auto follow-up (hrs)</span>
                <input
                  type="number"
                  min="0"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-teal-500 focus:bg-white"
                  value={stage.autoFollowUpHours || 0}
                  onChange={(event) =>
                    updateStage(index, {
                      autoFollowUpHours: Number(event.target.value || 0),
                    })
                  }
                />
              </label>
            </div>

            <label className="mt-4 block space-y-2">
              <span className="text-sm font-semibold text-slate-700">
                Stage actions (comma separated)
              </span>
              <input
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-teal-500 focus:bg-white"
                value={(stage.actions || []).join(', ')}
                onChange={(event) =>
                  updateStage(index, {
                    actions: event.target.value
                      .split(',')
                      .map((item) => item.trim())
                      .filter(Boolean),
                  })
                }
                placeholder="notify_owner, create_task, require_document"
              />
            </label>
          </div>
        ))}
      </div>
    </div>
  );
}
