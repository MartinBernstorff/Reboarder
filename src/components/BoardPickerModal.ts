import { App, FuzzySuggestModal, TFolder } from 'obsidian';

/** Pick a board (folder). The first folder is preselected. */
export class BoardPickerModal extends FuzzySuggestModal<TFolder> {
	private chosen = false;

	constructor(
		app: App,
		private readonly folders: TFolder[],
		private readonly onPick: (folder: TFolder) => void,
		private readonly onDismiss: () => void,
	) {
		super(app);
		this.setPlaceholder('New note in which board?');
		this.emptyStateText = 'No matching board in this mix';
	}

	getItems(): TFolder[] {
		return this.folders;
	}

	getItemText(folder: TFolder): string {
		return folder.path;
	}

	onChooseItem(folder: TFolder): void {
		this.chosen = true;
		this.onPick(folder);
	}

	onClose(): void {
		super.onClose();
		// onChooseItem runs after onClose; defer so a pick isn't reported as a dismissal.
		setTimeout(() => { if (!this.chosen) this.onDismiss(); }, 0);
	}
}
