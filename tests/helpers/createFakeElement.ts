export const createFakeAnimation = (): Animation =>
	({
		currentTime: null,
		startTime: null,
		playbackRate: 1,
		persist: (): void => {},
		play: (): void => {},
		pause: (): void => {},
		cancel: (): void => {},
		commitStyles: (): void => {}
	}) as unknown as Animation;

export const createFakeElement = (): Element =>
	Object.assign(new EventTarget(), {
		animate: createFakeAnimation
	}) as unknown as Element;
