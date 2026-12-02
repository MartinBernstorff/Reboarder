import { type FileRecord, isSnoozed } from 'src/model/FileRecord';
import { type FilePath } from 'src/model/brands';
import { compareCards, DEFAULT_SORT, type SortSpec } from 'src/model/sort';
import { interleave, type Mix } from 'src/model/mix';

/** A board's visible (not snoozed) cards, in the board's sort. */
export function boardQueue(files: readonly FileRecord[], board: FilePath, sort: SortSpec): FileRecord[] {
	return files
		.filter(it => it.path.startsWith(board + '/'))
		.filter(it => !isSnoozed(it))
		.sort(compareCards(sort));
}

/** A mix's cards: each board's queue in its own sort, interleaved by weight. */
export function mixCards(
	files: readonly FileRecord[],
	mix: Mix,
	boardSort: Record<string, SortSpec>,
): FileRecord[] {
	return interleave(mix.entries.map(entry => ({
		weight: entry.weight,
		items: boardQueue(files, entry.board, boardSort[entry.board] ?? DEFAULT_SORT),
	})));
}

/** The board a card belongs to, among the given boards (longest match wins). */
export function boardOf(file: FileRecord, boards: readonly FilePath[]): FilePath | undefined {
	return boards
		.filter(board => file.path.startsWith(board + '/'))
		.sort((a, b) => b.length - a.length)[0];
}
