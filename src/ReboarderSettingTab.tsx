import ReboarderPlugin from 'src/ReboarderPlugin';
import { SNOOZE_EXPIRE_KEY, type ExpireTime } from 'src/snooze/snooze';
import { ExpireTimeSchema } from 'src/model/brands';
import { PluginSettingTab, App, Setting, TFile, TFolder } from 'obsidian';
import { formatRatio, newMix, type Mix } from 'src/model/mix';
import { type FilePath } from 'src/model/brands';

export class ReboarderSettingTab extends PluginSettingTab {
	plugin: ReboarderPlugin;

	constructor(app: App, plugin: ReboarderPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		new Setting(containerEl)
			.setName('Card preview length')
			.setDesc('Maximum number of characters to show in card previews')
			.addText(text => text
				.setPlaceholder('200')
				.setValue(this.plugin.settings.cardPreviewLength.toString())
				.onChange(async (value) => {
					const parsed = parseInt(value);
					if (!isNaN(parsed) && parsed > 0) {
						this.plugin.settings.cardPreviewLength = parsed;
						await this.plugin.saveSettings();
					}
				}));

		new Setting(containerEl)
			.setName('Default snooze duration')
			.setDesc('Default number of hours for custom snooze')
			.addText(text => text
				.setPlaceholder('24')
				.setValue(this.plugin.settings.defaultSnoozeHours.toString())
				.onChange(async (value) => {
					const parsed = parseInt(value);
					if (!isNaN(parsed) && parsed > 0) {
						this.plugin.settings.defaultSnoozeHours = parsed;
						await this.plugin.saveSettings();
					}
				}));

		this.displayMixes(containerEl.createDiv());

		containerEl.createEl('h3', { text: 'Excluded Folders' });
		containerEl.createEl('p', {
			text: 'Folders to exclude from boards (one per line)',
			cls: 'setting-item-description'
		});

		// Snoozed notes (frontmatter) section
		containerEl.createEl('h3', { text: 'Snoozed Notes' });
		containerEl.createEl('p', { text: 'Notes currently snoozed (data stored in each note frontmatter).', cls: 'setting-item-description' });
		const snoozeContainer = containerEl.createEl('div', { cls: 'reboarder-snooze-list' });

		const refreshSnoozeList = () => {
			snoozeContainer.empty();
			const files = this.app.vault.getMarkdownFiles();
			const entries: { file: TFile; expire: ExpireTime; }[] = [];
			files.forEach(f => {
				const fm = this.app.metadataCache.getFileCache(f)?.frontmatter;
				if (!fm) return;
				const expire = fm[SNOOZE_EXPIRE_KEY];
				if (typeof expire === 'string') {
					entries.push({ file: f, expire: ExpireTimeSchema.parse(expire) });
				}
			});
			if (entries.length === 0) {
				snoozeContainer.createEl('div', { text: 'No snoozed notes' });
				return;
			}
			entries.sort((a, b) => a.expire.getTime() - b.expire.getTime()).forEach(entry => {
				const { file, expire } = entry;
				const row = snoozeContainer.createEl('div', { cls: 'reboarder-snooze-row' });
				row.createEl('div', { text: file.name, cls: 'reboarder-snooze-name' });
				row.createEl('div', { text: file.path, cls: 'reboarder-snooze-path' });
				row.createEl('div', { text: expire.toISOString(), cls: 'reboarder-snooze-expire' });
				const status = Date.now() < expire.getTime() ? 'active' : 'expired';
				row.createEl('div', { text: status, cls: `reboarder-snooze-status status-${status}` });
				const clearBtn = row.createEl('button', { text: 'Clear', cls: 'reboarder-snooze-clear' });
				clearBtn.addEventListener('click', async () => {
					await this.plugin.fileCollection.update(file.name, (draft) => {
						draft.snoozeInfo = {
							expireTime: undefined,
						};
					});
					refreshSnoozeList();
				});
			});
		};

		const expiredBtn = containerEl.createEl('button', { text: 'Remove expired snoozes', cls: 'mod-warning' });
		expiredBtn.addEventListener('click', async () => {
			const now = Date.now();
			const files = this.app.vault.getMarkdownFiles();
			for (const f of files) {
				const entry = this.plugin.getSnoozeEntry(f);
				if (entry && entry.expire.getTime() <= now) {
					await this.plugin.fileCollection.update(f.basename, (draft) => {
						draft.snoozeInfo = {
							expireTime: undefined,
						};
					});
				}
			}
			refreshSnoozeList();
		});

		refreshSnoozeList();
	}

	private displayMixes(el: HTMLElement): void {
		el.empty();
		const rerender = () => this.displayMixes(el);
		const save = () => this.plugin.saveSettings();

		el.createEl('h3', { text: 'Mixes' });
		el.createEl('p', {
			text: "A mix interleaves cards from several boards by weight. Each board's cards keep that board's sort. Weight 0 pauses a board.",
			cls: 'setting-item-description',
		});

		for (const mix of this.plugin.settings.mixes) {
			this.displayMix(el.createDiv({ cls: 'reboarder-mix' }), mix, rerender, save);
		}

		new Setting(el).addButton(btn => btn
			.setButtonText('New mix')
			.setCta()
			.onClick(async () => {
				this.plugin.settings.mixes.push(newMix());
				await save();
				rerender();
			}));
	}

	private displayMix(el: HTMLElement, mix: Mix, rerender: () => void, save: () => Promise<void>): void {
		new Setting(el)
			.setName('Name')
			.setHeading()
			.addText(text => text
				.setValue(mix.name)
				.onChange(async (value) => {
					mix.name = value;
					await save();
				}))
			.addButton(btn => btn
				.setButtonText('Open')
				.onClick(() => this.plugin.activateView({ kind: 'mix', id: mix.id })))
			.addExtraButton(btn => btn
				.setIcon('trash')
				.setTooltip('Delete mix')
				.onClick(async () => {
					this.plugin.settings.mixes = this.plugin.settings.mixes.filter(m => m.id !== mix.id);
					await save();
					rerender();
				}));

		let ratioSetting: Setting | null = null;
		const updateRatio = () => {
			if (!ratioSetting) return;
			const total = mix.entries.reduce((sum, e) => sum + e.weight, 0);
			ratioSetting.setDesc(mix.entries.length === 0 ? 'Add a board to start.' : mix.entries
				.map(e => `${e.board.split('/').pop()} ${total ? Math.round(100 * e.weight / total) : 0}%`)
				.join(' · '));
			ratioSetting.nameEl.setText(mix.entries.length ? `Ratio  ${formatRatio(mix.entries)}` : 'Ratio');
		};

		mix.entries.forEach((entry, index) => {
			const exists = this.app.vault.getAbstractFileByPath(entry.board) instanceof TFolder;
			const row = new Setting(el)
				.setName(entry.board)
				.setDesc(exists ? '' : 'Folder not found — kept until it comes back')
				.addText(text => {
					text.inputEl.type = 'number';
					text.inputEl.min = '0';
					text.inputEl.step = '1';
					text.inputEl.addClass('reboarder-mix-weight');
					text.setValue(String(entry.weight)).onChange(async (value) => {
						const weight = Number(value);
						if (!Number.isInteger(weight) || weight < 0) return;
						entry.weight = weight;
						row.settingEl.toggleClass('reboarder-mix-paused', weight === 0);
						updateRatio();
						await save();
					});
				})
				.addExtraButton(btn => btn
					.setIcon('x')
					.setTooltip('Remove board')
					.onClick(async () => {
						mix.entries.splice(index, 1);
						await save();
						rerender();
					}));
			row.settingEl.toggleClass('reboarder-mix-paused', entry.weight === 0);
			row.settingEl.toggleClass('reboarder-mix-missing', !exists);
		});

		const unused = this.plugin.getFolders()
			.map(f => f.path as FilePath)
			.filter(path => !mix.entries.some(e => e.board === path));
		if (unused.length > 0) {
			let toAdd = unused[0];
			new Setting(el)
				.setName('Add board')
				.addDropdown(dd => {
					unused.forEach(path => dd.addOption(path, path));
					dd.setValue(toAdd).onChange(value => { toAdd = value as FilePath; });
				})
				.addButton(btn => btn
					.setButtonText('Add')
					.onClick(async () => {
						mix.entries.push({ board: toAdd, weight: 1 });
						await save();
						rerender();
					}));
		}

		ratioSetting = new Setting(el).setName('Ratio');
		updateRatio();
	}
}
