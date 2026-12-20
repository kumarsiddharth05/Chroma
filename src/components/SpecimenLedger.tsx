import { useState } from 'react';
import { History, MessageSquare, RotateCcw, Trash2 } from 'lucide-react';
import { analyzeColor, computeDeltaE2000 } from '../engine/colorMath';
import type { VisualArtifact } from '../engine/types';
import { SpecimenFrame } from './visuals/SpecimenFrame';

export function SpecimenLedger({
  artifacts,
  onRestoreVersion,
  onDeleteArtifact,
  onDiscussArtifact,
  onOpenApplied,
}: {
  artifacts: VisualArtifact[];
  onRestoreVersion: (artifactId: string, versionIndex: number) => void;
  onDeleteArtifact: (artifactId: string) => void;
  onDiscussArtifact: (prompt: string) => void;
  onOpenApplied: (colors: string[]) => void;
}) {
  const [compareIds, setCompareIds] = useState<[string | null, string | null]>([null, null]);

  const compareA = artifacts.find((a) => a.id === compareIds[0]);
  const compareB = artifacts.find((a) => a.id === compareIds[1]);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="font-display text-2xl font-medium text-[var(--ink-primary)]">
            Visual Memory Ledger
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">
            Persistent record of palettes, specimens, and revisions created across your exploration.
          </p>
        </div>
        <span className="font-mono-tabular text-xs text-[var(--ink-muted)]">
          {artifacts.length} stored {artifacts.length === 1 ? 'artifact' : 'artifacts'}
        </span>
      </div>

      {compareA && compareB && (
        <SpecimenFrame
          title={`Ledger Comparison · ${compareA.title} vs. ${compareB.title}`}
          meta={`Anchor ΔE2000 = ${computeDeltaE2000(compareA.colors[0], compareB.colors[0]).deltaE}`}
          actions={
            <button
              type="button"
              onClick={() => setCompareIds([null, null])}
              className="px-2.5 py-1 text-xs border border-[var(--border-hairline)] rounded hover:bg-[var(--bg-subtle)]"
            >
              Clear Comparison
            </button>
          }
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[compareA, compareB].map((item) => (
              <div key={item.id}>
                <div className="text-xs font-medium text-[var(--ink-primary)] mb-1.5">
                  {item.title}
                </div>
                <div className="flex h-12 rounded overflow-hidden border border-[var(--border-hairline)]">
                  {item.colors.map((hex, i) => (
                    <div
                      key={i}
                      className="flex-1 flex items-end p-1.5"
                      style={{
                        backgroundColor: hex,
                        color: analyzeColor(hex).idealTextHex,
                      }}
                    >
                      <span className="font-mono-tabular text-[10px]">{hex}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </SpecimenFrame>
      )}

      {artifacts.length === 0 ? (
        <div className="p-10 text-center border border-[var(--border-hairline)] rounded-lg bg-[var(--bg-surface)]">
          <h2 className="font-display text-lg font-medium text-[var(--ink-primary)]">
            No saved artifacts yet
          </h2>
          <p className="text-sm text-[var(--ink-secondary)] mt-1.5 max-w-md mx-auto">
            Generate a palette in Dialogue or save a specimen in the Laboratory to track revisions, compare versions, and apply palettes across design previews.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {artifacts.map((art) => {
            const isSelectedForCompare =
              compareIds[0] === art.id || compareIds[1] === art.id;
            return (
              <SpecimenFrame
                key={art.id}
                title={art.title}
                meta={`ID: ${art.id} · ${art.history.length} ${art.history.length === 1 ? 'revision' : 'revisions'} · Updated ${new Date(art.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
                actions={
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        setCompareIds(([a, b]) => {
                          if (a === art.id) return [b, null];
                          if (b === art.id) return [a, null];
                          if (!a) return [art.id, b];
                          return [a, art.id];
                        });
                      }}
                      className={`px-2.5 py-1 text-xs rounded border transition-colors whitespace-nowrap shrink-0 ${
                        isSelectedForCompare
                          ? 'bg-[var(--accent-ink)] text-[var(--accent-fg)] border-[var(--accent-ink)]'
                          : 'border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      {isSelectedForCompare ? 'Selected' : 'Compare'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenApplied(art.colors)}
                      className="px-2.5 py-1 text-xs rounded border border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)] whitespace-nowrap shrink-0"
                    >
                      Apply Preview
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onDiscussArtifact(
                          `Analyze the visual hierarchy and material associations of "${art.title}" (${art.colors.join(', ')}).`
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)] whitespace-nowrap shrink-0"
                    >
                      <MessageSquare className="w-3 h-3" />
                      <span>Discuss</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteArtifact(art.id)}
                      aria-label={`Delete ${art.title}`}
                      className="p-1.5 text-[var(--ink-muted)] hover:text-rose-600 rounded border border-transparent hover:border-[var(--border-hairline)] shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                }
              >
                <div className="flex h-16 rounded overflow-hidden border border-[var(--border-hairline)]">
                  {art.colors.map((hex, i) => (
                    <div
                      key={i}
                      style={{
                        backgroundColor: hex,
                        width: `${art.proportions[i] ?? Math.round(100 / art.colors.length)}%`,
                        color: analyzeColor(hex).idealTextHex,
                      }}
                      className="flex flex-col justify-between p-2"
                    >
                      <span className="font-mono-tabular text-[10px] opacity-80">
                        {art.proportions[i] ?? Math.round(100 / art.colors.length)}%
                      </span>
                      <span className="font-mono-tabular text-xs font-medium">{hex}</span>
                    </div>
                  ))}
                </div>

                {art.history.length > 1 && (
                  <div className="mt-3 pt-3 border-t border-[var(--border-hairline)]">
                    <div className="flex items-center gap-1.5 text-xs text-[var(--ink-muted)] mb-2">
                      <History className="w-3.5 h-3.5" />
                      <span>Modification History</span>
                    </div>
                    <div className="space-y-1.5">
                      {art.history.map((rev, idx) => (
                        <div
                          key={rev.version}
                          className="flex items-center justify-between gap-3 text-xs py-1"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="font-mono-tabular text-[var(--ink-muted)]">
                              v{rev.version}
                            </span>
                            <div className="flex gap-1">
                              {rev.colors.map((c, ci) => (
                                <span
                                  key={ci}
                                  className="w-3.5 h-3.5 rounded-[2px] border border-black/15"
                                  style={{ backgroundColor: c }}
                                />
                              ))}
                            </div>
                            <span className="text-[var(--ink-secondary)] truncate">
                              {rev.note}
                            </span>
                          </div>
                          {idx < art.history.length - 1 && (
                            <button
                              type="button"
                              onClick={() => onRestoreVersion(art.id, idx)}
                              className="inline-flex items-center gap-1 text-xs text-[var(--ink-primary)] hover:underline whitespace-nowrap shrink-0"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Restore</span>
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </SpecimenFrame>
            );
          })}
        </div>
      )}
    </div>
  );
}
