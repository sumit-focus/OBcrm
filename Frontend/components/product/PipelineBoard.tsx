'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import {
  DragDropContext,
  Draggable,
  Droppable,
  type DropResult,
} from '@hello-pangea/dnd';
import { ArrowRight, Clock3, Users } from 'lucide-react';
import { StatusPill } from '@/components/app/shared';

export type PipelineStage = {
  id: string;
  label: string;
  description?: string;
  color?: string;
  count?: number;
};

export type PipelineCard = {
  id: string;
  title: string;
  subtitle?: string;
  contact?: string;
  owner?: string;
  assignees?: string[];
  score?: number;
  nextAction?: string;
  history?: string;
  href?: string;
  tone?: string;
  tags?: string[];
};

type PipelineBoardProps = {
  stages: PipelineStage[];
  itemsByStage: Record<string, PipelineCard[]>;
  onMove: (params: {
    itemId: string;
    sourceStageId: string;
    destinationStageId: string;
    destinationIndex: number;
  }) => void | Promise<void>;
  loadingCardId?: string;
};

function initialsFrom(value: string) {
  return String(value || 'NA')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

export default function PipelineBoard({
  stages,
  itemsByStage,
  onMove,
  loadingCardId = '',
}: PipelineBoardProps) {
  const safeStages = useMemo(
    () =>
      stages.map((stage) => ({
        ...stage,
        count: itemsByStage[stage.id]?.length || stage.count || 0,
      })),
    [itemsByStage, stages]
  );

  const handleDragEnd = (result: DropResult) => {
    const { destination, source, draggableId } = result;

    if (!destination) {
      return;
    }

    if (
      destination.droppableId === source.droppableId &&
      destination.index === source.index
    ) {
      return;
    }

    onMove({
      itemId: draggableId,
      sourceStageId: source.droppableId,
      destinationStageId: destination.droppableId,
      destinationIndex: destination.index,
    });
  };

  return (
    <DragDropContext onDragEnd={handleDragEnd}>
      <div className="overflow-x-auto pb-3">
        <div className="flex min-w-[1180px] gap-4">
          {safeStages.map((stage) => (
            <Droppable droppableId={stage.id} key={stage.id}>
              {(provided, snapshot) => (
                <section
                  ref={provided.innerRef}
                  {...provided.droppableProps}
                  className={`flex w-[310px] flex-shrink-0 flex-col rounded-[1.9rem] border p-4 shadow-[0_24px_80px_rgba(15,23,42,0.08)] transition ${
                    snapshot.isDraggingOver
                      ? 'border-sky-300 bg-sky-50/80'
                      : 'border-slate-200 bg-white/95'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 pb-4">
                    <div>
                      <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-slate-500">
                        {stage.label}
                      </p>
                      <p className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-slate-950">
                        {stage.count}
                      </p>
                      {stage.description ? (
                        <p className="mt-2 text-sm text-slate-500">{stage.description}</p>
                      ) : null}
                    </div>
                    <span
                      className="inline-flex h-12 w-3 rounded-full"
                      style={{ backgroundColor: stage.color || '#113a63' }}
                    />
                  </div>

                  <div className="space-y-3">
                    {(itemsByStage[stage.id] || []).map((item, index) => (
                      <Draggable draggableId={item.id} index={index} key={item.id}>
                        {(dragProvided, dragSnapshot) => (
                          <article
                            ref={dragProvided.innerRef}
                            {...dragProvided.draggableProps}
                            {...dragProvided.dragHandleProps}
                            className={`rounded-[1.5rem] border border-slate-200 bg-slate-50/80 p-4 transition ${
                              dragSnapshot.isDragging ? 'shadow-xl ring-2 ring-sky-200' : 'hover:border-slate-300 hover:bg-white'
                            } ${loadingCardId === item.id ? 'opacity-60' : ''}`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="truncate text-base font-semibold text-slate-950">
                                  {item.title}
                                </p>
                                {item.subtitle ? (
                                  <p className="mt-1 text-sm text-slate-500">{item.subtitle}</p>
                                ) : null}
                              </div>
                              <div className="flex items-center gap-2">
                                {item.score !== undefined ? (
                                  <div className="rounded-full bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white">
                                    {item.score}
                                  </div>
                                ) : null}
                                <StatusPill tone={item.tone || 'pending'}>
                                  {String(item.tone || 'active').replace(/_/g, ' ')}
                                </StatusPill>
                              </div>
                            </div>

                            <div className="mt-4 space-y-2 text-sm text-slate-600">
                              {item.contact ? <p>{item.contact}</p> : null}
                              {item.owner ? (
                                <div className="flex items-center gap-2">
                                  <Users className="h-4 w-4 text-slate-400" />
                                  <span>{item.owner}</span>
                                </div>
                              ) : null}
                              {item.nextAction ? (
                                <div className="flex items-center gap-2">
                                  <Clock3 className="h-4 w-4 text-slate-400" />
                                  <span>{item.nextAction}</span>
                                </div>
                              ) : null}
                            </div>

                            {item.assignees?.length ? (
                              <div className="mt-4 flex items-center gap-2">
                                {item.assignees.slice(0, 3).map((assignee) => (
                                  <span
                                    key={`${item.id}-${assignee}`}
                                    className="inline-flex h-8 min-w-[2rem] items-center justify-center rounded-full bg-white px-2 text-[11px] font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200"
                                  >
                                    {initialsFrom(assignee)}
                                  </span>
                                ))}
                                {item.assignees.length > 3 ? (
                                  <span className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
                                    +{item.assignees.length - 3}
                                  </span>
                                ) : null}
                              </div>
                            ) : null}

                            {item.tags?.length ? (
                              <div className="mt-4 flex flex-wrap gap-2">
                                {item.tags.slice(0, 3).map((tag) => (
                                  <span
                                    key={`${item.id}-${tag}`}
                                    className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500 ring-1 ring-slate-200"
                                  >
                                    {tag}
                                  </span>
                                ))}
                              </div>
                            ) : null}

                            <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-200/80 pt-4">
                              <p className="text-xs text-slate-500">
                                {item.history || 'History tracking available in lead activity.'}
                              </p>
                              {item.href ? (
                                <Link
                                  href={item.href}
                                  className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-[0.16em] text-slate-700 transition hover:text-slate-950"
                                >
                                  Open
                                  <ArrowRight className="h-3.5 w-3.5" />
                                </Link>
                              ) : null}
                            </div>
                          </article>
                        )}
                      </Draggable>
                    ))}
                    {provided.placeholder}
                    {!(itemsByStage[stage.id] || []).length ? (
                      <div className="rounded-[1.5rem] border border-dashed border-slate-300 bg-slate-50/60 px-4 py-10 text-center text-sm text-slate-400">
                        Drop a record here
                      </div>
                    ) : null}
                  </div>
                </section>
              )}
            </Droppable>
          ))}
        </div>
      </div>
    </DragDropContext>
  );
}
