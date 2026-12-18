import type { JsonDiffResult } from '@remakelive/ui/advanced';

export type JsonDiff = JsonDiffResult;
export {
  type DiffRowKind, type CharRange, type DiffRow, type DiffStats, type DiffJsonOptions,
  type EditOp, diffSequences, wordRanges, type DiffSegment, segmentLine, diffLines,
  diffJson, type DiffItem, type FoldOptions, foldRows, jsonEqual, type KeyChanges, changedTopLevelKeys,
} from '@remakelive/ui/advanced';
