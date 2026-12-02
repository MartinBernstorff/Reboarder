import React from 'react';
import { TFolder, TFile } from 'obsidian';
import { useApp, usePlugin } from 'src/hooks';
import { Board, type ResolvedSource } from 'src/components/Board';
import { type FileRecord } from 'src/model/FileRecord';
import { type CardSource, type Mix } from 'src/model/mix';
import { type SortSpec } from 'src/model/sort';

export const ReboarderView: React.FC<{
	source: CardSource | null;
	/** Snapshots of settings, so edits re-render (settings are mutated in place). */
	mixes: Mix[];
	boardSort: Record<string, SortSpec>;
	onOpenFile: (file: TFile) => void;
}> = ({ source, mixes, boardSort, onOpenFile }) => {
	const app = useApp();
	const plugin = usePlugin();

	const handleOpenNote = (file: FileRecord) => {
		const tfile = app.vault.getAbstractFileByPath(file.path);
		if (!(tfile instanceof TFile)) {
			console.error('handleOpenNote: TFile not found for', file.name);
			return;
		}
		onOpenFile(tfile);
	};

	if (!source) {
		return (
			<div className="reboarder-container">
				<div className="reboarder-empty">Loading board...</div>
			</div>
		);
	}

	let resolved: ResolvedSource | null = null;
	let key = '';
	if (source.kind === 'board') {
		const folder = app.vault.getAbstractFileByPath(source.path);
		if (folder instanceof TFolder) {
			resolved = { kind: 'board', folder };
			key = `board:${folder.path}`;
		}
	} else {
		const mix = mixes.find(m => m.id === source.id);
		if (mix) {
			resolved = { kind: 'mix', mix, boardSort };
			key = `mix:${mix.id}`;
		}
	}

	if (!resolved) {
		return (
			<div className="reboarder-container">
				<div className="reboarder-empty">{source.kind === 'mix' ? 'Mix not found.' : 'Board not found.'}</div>
			</div>
		);
	}

	return (
		<div className="reboarder-container">
			<div className="reboarder-boards">
				<Board
					key={key}
					source={resolved}
					plugin={plugin}
					onOpenNote={handleOpenNote}
				/>
			</div>
		</div>
	);
};
