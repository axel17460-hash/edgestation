import { invoke } from '@tauri-apps/api/core';

/**
 * Gives the keyboard focus to the page of this window (see apps/desktop/src/focus.rs). Windows
 * allows this only right after user input to this app, for example a global shortcut. Resolves
 * to true if the focus came from another window.
 */
export const borrowFocus = () => invoke<boolean>('focus_borrow');

/** Gives the focus back. Resolves to false if the Edge did not have it, and then it stays. */
export const returnFocus = () => invoke<boolean>('focus_return');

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

/**
 * True after a text field or a web view took the focus from another app. The user can go to an app
 * since then. Only the host can tell (see `focus_return`).
 */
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
	return returnFocus().catch((error: unknown) => {
		console.error(error);
		return false;
	});
};

/**
 * Gives the keyboard to web view `view`, a label from `webview_open`. The web view keeps it until
 * the user touches something else on the Edge.
 */
export function lendFocusToView(view: string) {
	void borrow(view);
}

/** Gives the keyboard to web view `view`, or gives it back if this view has it. */
export async function toggleFocusOfView(view: string) {
	if (lent && holder === view && (await giveBack())) return;
	await borrow(view);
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
		else if (lent && !path.some(isKeyboardButton)) void giveBack();
	};
	document.addEventListener('pointerdown', touched, true);
	return () => {
		document.removeEventListener('pointerdown', touched, true);
		lent = false;
	};
}
