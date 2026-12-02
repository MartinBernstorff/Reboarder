import { z } from 'zod';
import { FilePathSchema, type FilePath } from 'src/model/brands';

export const MixIdSchema = z.string().brand('MixId');
export type MixId = z.infer<typeof MixIdSchema>;

/** A board in a mix, with its weight. Weight 0 pauses the board. */
export interface MixEntry {
	board: FilePath;
	weight: number;
}

/** A named list of boards whose cards are interleaved by weight. */
export interface Mix {
	id: MixId;
	name: string;
	entries: MixEntry[];
}

/** What a Reboarder leaf shows. */
export type CardSource =
	| { kind: 'board'; path: FilePath }
	| { kind: 'mix'; id: MixId };

export function newMixId(): MixId {
	return MixIdSchema.parse(`${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);
}

export function newMix(name = 'New mix'): Mix {
	return { id: newMixId(), name, entries: [] };
}

/** Parse leaf state, accepting the legacy `selectedBoardPath` shape. */
export function parseCardSource(state: unknown): CardSource | null {
	if (!state || typeof state !== 'object') return null;
	const s = state as { source?: CardSource; selectedBoardPath?: string };
	if (s.source?.kind === 'board') return { kind: 'board', path: FilePathSchema.parse(s.source.path) };
	if (s.source?.kind === 'mix') return { kind: 'mix', id: MixIdSchema.parse(s.source.id) };
	if (s.selectedBoardPath) return { kind: 'board', path: FilePathSchema.parse(s.selectedBoardPath) };
	return null;
}

/** "5 : 6 : 6" */
export function formatRatio(entries: MixEntry[]): string {
	return entries.map(e => e.weight).join(' : ');
}

export interface WeightedQueue<T> {
	weight: number;
	items: readonly T[];
}

/**
 * Smooth weighted round-robin: spreads items evenly by weight, keeping each
 * queue's own order. Queues with weight 0 are skipped; a queue that runs out
 * drops out and the rest continue at their relative weights.
 * Ties go to the earlier queue, so the output is deterministic.
 */
export function interleave<T>(queues: readonly WeightedQueue<T>[]): T[] {
	const state = queues
		.filter(q => q.weight > 0 && q.items.length > 0)
		.map(q => ({ ...q, next: 0, current: 0 }));
	const out: T[] = [];
	let live = state;
	while (live.length > 0) {
		const total = live.reduce((sum, q) => sum + q.weight, 0);
		let pick = live[0];
		for (const q of live) {
			q.current += q.weight;
			if (q.current > pick.current) pick = q;
		}
		pick.current -= total;
		out.push(pick.items[pick.next++]);
		live = live.filter(q => q.next < q.items.length);
	}
	return out;
}
