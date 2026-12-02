import {
	TFolder,
	WorkspaceLeaf,
	ItemView,
	ViewStateResult
} from 'obsidian';
import { StrictMode } from 'react';
import { Root, createRoot } from 'react-dom/client';
import { ReboarderView as ReactReboarderView } from 'src/View';
import { AppContext, PluginContext } from 'src/hooks';
import type ReboarderPlugin from 'src/ReboarderPlugin';
import { type CardSource, parseCardSource } from 'src/model/mix';
import { Workspace } from './Workspace';

export const REBOARDER_VIEW_TYPE = 'reboarder-view';

export class ReboarderView extends ItemView {
	source: CardSource | null = null;
	plugin: ReboarderPlugin;
	root: Root | null = null;

	constructor(leaf: WorkspaceLeaf, plugin: ReboarderPlugin) {
		super(leaf);
		this.plugin = plugin;
	}

	getViewType() {
		return REBOARDER_VIEW_TYPE;
	}

	getDisplayText() {
		const source = this.source;
		if (source?.kind === 'mix') {
			const mix = this.plugin.settings.mixes.find(m => m.id === source.id);
			return mix ? `Mix: ${mix.name}` : 'Reboarder';
		}
		if (source?.kind === 'board') {
			const folder = this.app.vault.getAbstractFileByPath(source.path);
			if (folder instanceof TFolder) return `Board: ${folder.name}`;
		}
		return 'Reboarder';
	}

	getIcon() {
		return this.source?.kind === 'mix' ? 'layers' : 'kanban-square';
	}

	getState() {
		return { source: this.source };
	}

	async setState(state: unknown, result: ViewStateResult) {
		const source = parseCardSource(state);
		if (source) {
			this.source = source;
			this.refresh();
		}
		return super.setState(state, result);
	}

	/** Re-render with the current settings, e.g. after a mix was edited. */
	refresh() {
		// Obsidian has no public API to refresh the tab title; updateHeader is internal.
		(this.leaf as unknown as { updateHeader?: () => void }).updateHeader?.();
		this.renderReactComponent();
	}

	renderReactComponent() {
		if (!this.root) return;

		const { mixes, boardSort } = this.plugin.settings;
		this.root.render(
			<StrictMode>
				<AppContext.Provider value={this.app}>
					<PluginContext.Provider value={this.plugin}>
						<ReactReboarderView
							source={this.source}
							mixes={structuredClone(mixes)}
							boardSort={structuredClone(boardSort)}
							onOpenFile={
								(file) => Workspace.openAndFocusFile(file, this.app)
							}
						/>
					</PluginContext.Provider>
				</AppContext.Provider>
			</StrictMode>
		);
	}

	async onOpen() {
		const container = this.containerEl.children[1];
		container.empty();
		container.addClass('reboarder-container');

		this.root = createRoot(container);
		this.renderReactComponent();
	}

	async onClose() {
		this.root?.unmount();
	}
}
