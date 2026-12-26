import { invoke } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { cleanupOf } from './events';

/**
 * Gives the keyboard focus to the page of this window (see apps/desktop/src/focus.rs). Windows
 * allows this only right after user input to this app, for example a global shortcut. Resolves
 * to true if the focus came from another window.
 */
export const borrowFocus = () => invoke<boolean>('focus_borrow');

export const returnFocus = () => invoke('focus_return');

const UNTYPED = new Set([
	'button',
	'checkbox',
	'color',
	'file',
	'hidden',
	'image',
	'radio',
	'range',
	'reset',
	'submit'
]);

export function isTextField(target: EventTarget | null): boolean {
	const el = target as Partial<HTMLInputElement> | null;
	if (el?.isContentEditable || el?.tagName === 'TEXTAREA') return true;
	return el?.tagName === 'INPUT' && !UNTYPED.has(el.type ?? 'text');
}

/** Marks the keyboard button of a web view. Its press decides where the focus goes. */
export const KEYBOARD_BUTTON = 'data-keyboard-button';

const isKeyboardButton = (target: EventTarget) =>
	(target as Partial<Element>).hasAttribute?.(KEYBOARD_BUTTON) === true;

/** True when a text field or a web view took the focus from another app, and the Edge has it. */
let lent = false;
/** The web view that borrowed the focus last. `undefined` if it was a text field. */
let holder: string | undefined;

const borrow = (view?: string) => {
	holder = view;
	return invoke<boolean>('focus_borrow', { view }).then((took) => {
		if (took) lent = true;
	}, console.error);
};

const giveBack = () => {
	lent = false;
	returnFocus().catch(console.error);
};

/**
 * Gives the keyboard to web view `view`, a label from `webview_open`. The web view keeps it until
 * the user touches something else on the Edge.
 */
export function lendFocusToView(view: string) {
	void borrow(view);
}

/** Gives the keyboard to web view `view`, or gives it back if this view already borrowed it. */
export function toggleFocusOfView(view: string) {
	if (lent && holder === view) giveBack();
	else void borrow(view);
}

/**
 * Lends the keyboard focus to the text fields on the Edge, because the Edge window cannot take
 * it. A text field borrows the focus when the user touches it. It gives the focus back when the
 * user touches something else on the Edge. Returns a function that stops this.
 */
export function lendFocusToTextFields(): () => void {
	const touched = (event: PointerEvent) => {
		// In the shadow root of a widget, `target` is the widget host. The first item of the path is
		// the element that the user touched.
		const path = event.composedPath();
		// Always ask the host. The page cannot tell where the keyboard is (see focus.rs).
		if (isTextField(path[0])) void borrow();
		else if (lent && !path.some(isKeyboardButton)) giveBack();
	};
	// If the user goes to another app, there is nothing to give back. Use the focus event of the
	// window, becuase the blur event of the page also fires when the host moves the focus.
	const stopListening = cleanupOf(
		getCurrentWindow().onFocusChanged(({ payload: focused }) => {
			if (!focused) lent = false;
		})
	);
	document.addEventListener('pointerdown', touched, true);
	return () => {
		document.removeEventListener('pointerdown', touched, true);
		stopListening();
		lent = false;
	};
}
