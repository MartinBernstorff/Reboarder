import { type FileRecord, isSnoozed } from 'src/model/FileRecord';
import { type FilePath } from 'src/model/brands';
import { compareCards, DEFAULT_SORT, type SortSpec } from 'src/model/sort';
import { type Credits, interleaveWithSource, type Mix, stepCredits, type WeightedQueue } from 'src/model/mix';

/** A board's visible (not snoozed) cards, in the board's sort. */
export function boardQueue(files: readonly FileRecord[], board: FilePath, sort: SortSpec): FileRecord[] {
	return files
		.filter(it => it.path.startsWith(board + '/'))
		.filter(it => !isSnoozed(it))
		.sort(compareCards(sort));
}

/** A mix's queues: each board's cards in its own sort, keyed by board path. */
export function mixQueues(
	files: readonly FileRecord[],
	mix: Mix,
	boardSort: Record<string, SortSpec>,
): WeightedQueue<FileRecord>[] {
	return mix.entries.map(entry => ({
		key: entry.board,
		weight: entry.weight,
		items: boardQueue(files, entry.board, boardSort[entry.board] ?? DEFAULT_SORT),
	}));
}

/** Where a mix's rotation stands: credits, and the card that was on top. */
export interface MixRotation {
	credits: Credits;
	head: { path: FilePath; board: string } | null;
}

export const NEW_ROTATION: MixRotation = { credits: {}, head: null };

export function sameRotation(a: MixRotation, b: MixRotation): boolean {
	const keys = new Set([...Object.keys(a.credits), ...Object.keys(b.credits)]);
	return a.head?.path === b.head?.path
		&& a.head?.board === b.head?.board
		&& [...keys].every(k => a.credits[k] === b.credits[k]);
}

/**
 * A mix's cards, interleaved by weight, continuing the rotation from `prev`.
 * If the card that was on top is gone (snoozed, moved, deleted), its board
 * counts as served, so the next board in the rotation comes up rather than
 * that board's next card. Other changes leave the rotation as it was.
 */
export function mixCards(
	queues: readonly WeightedQueue<FileRecord>[],
	prev: MixRotation,
): { cards: FileRecord[]; rotation: MixRotation } {
	const headGone = prev.head !== null
		&& !queues.some(q => q.items.some(it => it.path === prev.head!.path));
	const credits = headGone ? stepCredits(queues, prev.credits, prev.head!.board) : prev.credits;
	const order = interleaveWithSource(queues, credits);
	const top = order[0];
	return {
		cards: order.map(x => x.item),
		rotation: { credits, head: top ? { path: top.item.path, board: top.key } : null },
	};
}

/** The board a card belongs to, among the given boards (longest match wins). */
export function boardOf(file: FileRecord, boards: readonly FilePath[]): FilePath | undefined {
	return boards
		.filter(board => file.path.startsWith(board + '/'))
		.sort((a, b) => b.length - a.length)[0];
}
