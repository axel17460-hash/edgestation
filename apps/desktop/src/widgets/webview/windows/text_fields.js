// Runs in each page of a view, before the scripts of the page (see text_fields.rs, which puts the
// secret in). It tells the host when the user taps or clicks a place that takes typed text. A
// scroll that starts on a text field makes no click, so it does not count.
(() => {
	const host = globalThis.chrome?.webview;
	if (!host) return;
	// Keep the function of the browser. The page can replace it later to read the secret.
	// The message is a string, because the handler of wry fails on all others. Then WebView2 does not
	// call the handler of the app.
	const tell = host.postMessage.bind(host);

	const UNTYPED = /^(button|checkbox|color|file|hidden|image|radio|range|reset|submit)$/;

	const takesText = (el) => {
		if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
		if (el.isContentEditable) return true;
		const typed = el.tagName === 'INPUT' ? !UNTYPED.test(el.type) : el.tagName === 'TEXTAREA';
		return typed && !el.disabled && !el.readOnly;
	};

	addEventListener(
		'click',
		(event) => {
			// The browser sets `isTrusted` only for the input of the user, not for a click that the
			// page makes. The path also has the fields in a shadow root. A click on a label puts the
			// cursor in its field.
			if (!event.isTrusted) return;
			if (event.composedPath().some((el) => takesText(el) || takesText(el.control))) {
				tell('text-field SECRET');
			}
		},
		true
	);
})();
