`api.floatingVideo` holds a place for the browser's floating video (picture-in-picture) over an element of your widget. When the user pops a video out of a page, for example on YouTube, its window comes over the element by itself.

```ts
floatingVideo(el: HTMLElement, onChange: (open: boolean) => unknown): () => void
```

It needs `"permissions": ["video"]` in the [manifest](/docs/manifest#permissions); without it, the widget gets its error card. It works on Windows, on the pages of the Edge. On Linux, and in Ambient, it shows the error card.

```js main.js
export default {
	mount(el, api) {
		api.floatingVideo(el, (open) => {
			el.textContent = open ? '' : 'No floating video';
			api.idle(!open);
		});
	}
};
```

`onChange` runs once with the current state, then each time a video opens or closes. With [`api.idle`](/docs/api/helpers#api-idle), as above, the card can take room only while there is a video.

## How it shows

The video stays in the browser's own window, with the browser's controls. EdgeStation only moves it, so:

- It is as large as fits in `el`, in the middle, and keeps its shape.
- It is above the page. While pages slide, and while no card on screen holds it, it goes behind the Edge and keeps playing.
- It takes every touch on its area. The keyboard goes back to the app in front after the touch.
- When the user drags it off the Edge, it stays where they put it, and `onChange` gets `false`. When they drag it back onto the Edge, it returns to the card.
- There is one floating video, so the first widget on screen gets it.
- When the widget unmounts, the video goes back to where the browser opened it. `api.floatingVideo` also returns a function that does this sooner.

It knows the windows of Chrome, Edge, Firefox, Brave, Opera, Vivaldi and other browsers built on the same engines. A browser that runs as administrator keeps its window, because Windows doesn't let EdgeStation move it.
