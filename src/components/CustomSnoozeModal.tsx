import React, { useState, useRef, useEffect } from 'react';
import { Notice } from 'obsidian';
import parseDuration from 'parse-duration';
import { usePlugin } from 'src/hooks';
import { type FileRecord } from 'src/model/FileRecord';

interface CustomSnoozeModalProps {
	file: FileRecord;
	isOpen: boolean;
	onClose: () => void;
}

export const CustomSnoozeModal: React.FC<CustomSnoozeModalProps> = ({
	file,
	isOpen,
	onClose,
}) => {
	const plugin = usePlugin();
	const inputRef = useRef<HTMLInputElement>(null);
	const defaultHours = plugin.settings.defaultSnoozeHours;
	const defaultInput = defaultHours % 24 === 0 ? `${defaultHours / 24}d` : `${defaultHours}h`;
	const [input, setInput] = useState(defaultInput);
	const durationMs = parseDuration(input);
	const isValid = durationMs !== null && durationMs > 0;

	useEffect(() => {
		if (isOpen && inputRef.current) {
			inputRef.current.select();
		}
	}, [isOpen]);

	useEffect(() => {
		const handleKeyDown = (e: KeyboardEvent) => {
			if (!isOpen) return;

			if (e.key === 'Enter') {
				e.preventDefault();
				handleSnooze();
			} else if (e.key === 'Escape') {
				e.preventDefault();
				setInput(defaultInput);
				onClose();
			}
		};

		document.addEventListener('keydown', handleKeyDown);
		return () => document.removeEventListener('keydown', handleKeyDown);
	}, [isOpen, input]);

	const handleSnooze = () => {
		if (!isValid) {
			new Notice(`Could not parse snooze duration "${input}"`);
			return;
		}
		plugin.snoozeNote(file, durationMs / (60 * 60 * 1000));
		new Notice(`Snoozed ${file.name} for ${input.trim()}`);
		onClose();
	};

	if (!isOpen) return null;

	return (
		<div className="reboarder-modal-backdrop">
			<div className="reboarder-modal">
				<h2>Custom Snooze</h2>
				<div className="reboarder-modal-content">
					<label>
						Duration:
						<input
							ref={inputRef}
							type="text"
							value={input}
							onChange={(e) => setInput(e.target.value)}
							placeholder="e.g. 1h, 1d, 2w, 1d 4h"
							aria-invalid={!isValid}
						/>
					</label>
				</div>
				<div className="reboarder-modal-buttons">
					<button onClick={onClose}>Cancel</button>
					<button onClick={handleSnooze} className="mod-cta" disabled={!isValid}>
						Snooze
					</button>
				</div>
			</div>
		</div>
	);
};
