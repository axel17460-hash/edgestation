export function h(tag, className, ...children) {
	const el = document.createElement(tag);
	if (className) el.className = className;
	el.append(...children.filter((child) => child != null));
	return el;
}

/** A button for a finger: no focus ring left behind by a touch. */
export function tap(api, className, onTap, ...children) {
	const el = h('button', className, ...children);
	el.type = 'button';
	el.addEventListener('pointerdown', (event) => event.pointerType === 'touch' && event.preventDefault());
	el.addEventListener('click', api.guard(onTap));
	return el;
}
