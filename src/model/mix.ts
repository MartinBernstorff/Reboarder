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
	/** Stable identity, used to key rotation credits. */
	key: string;
	weight: number;
	items: readonly T[];
}

/**
 * Smooth weighted round-robin credit per queue key; missing keys count as 0.
 * Carrying these across recomputes lets the rotation continue where it left
 * off instead of restarting from the first queue.
 */
export type Credits = Readonly<Record<string, number>>;

const isLive = <T>(q: WeightedQueue<T>) => q.weight > 0 && q.items.length > 0;

/**
 * Commit one SWRR step that served queue `picked`: every live queue gains its
 * weight and the picked queue pays the total. `picked` counts as live even if
 * the served item was its last. Queues that are not live afterwards have their
 * credit dropped, so a board that comes back does not jump ahead on stale credit.
 */
export function stepCredits<T>(queues: readonly WeightedQueue<T>[], credits: Credits, picked: string): Credits {
	const took = queues.filter(q => q.weight > 0 && (q.items.length > 0 || q.key === picked));
	if (!took.some(q => q.key === picked)) return credits;
	const total = took.reduce((sum, q) => sum + q.weight, 0);
	const next: Record<string, number> = {};
	for (const q of took) {
		if (!isLive(q)) continue;
		next[q.key] = (credits[q.key] ?? 0) + q.weight - (q.key === picked ? total : 0);
	}
	return next;
}

/**
 * Smooth weighted round-robin: spreads items evenly by weight, keeping each
 * queue's own order. Queues with weight 0 are skipped; a queue that runs out
 * drops out and the rest continue at their relative weights.
 * `credits` seeds the rotation; ties go to the earlier queue, so the output is
 * deterministic. Each item is returned with the key of the queue it came from.
 */
export function interleaveWithSource<T>(
	queues: readonly WeightedQueue<T>[],
	credits: Credits = {},
): { item: T; key: string }[] {
	let live = queues
		.filter(isLive)
		.map(q => ({ ...q, next: 0, current: credits[q.key] ?? 0 }));
	const out: { item: T; key: string }[] = [];
	while (live.length > 0) {
		const total = live.reduce((sum, q) => sum + q.weight, 0);
		for (const q of live) q.current += q.weight;
		let pick = live[0];
		for (const q of live) {
			if (q.current > pick.current) pick = q;
		}
		pick.current -= total;
		out.push({ item: pick.items[pick.next++], key: pick.key });
		live = live.filter(q => q.next < q.items.length);
	}
	return out;
}

export function interleave<T>(queues: readonly WeightedQueue<T>[], credits: Credits = {}): T[] {
	return interleaveWithSource(queues, credits).map(x => x.item);
}
