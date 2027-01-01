export const createFakeAnimation = (): Animation => {
	const timing: EffectTiming = { direction: "normal" };
	let startTime: Animation["startTime"] = null;

	return {
		currentTime: null,
		get startTime(): Animation["startTime"] {
			return startTime;
		},
		set startTime(value: Animation["startTime"]) {
			startTime = value;
		},
		playbackRate: 1,
		effect: {
			getTiming: (): EffectTiming => ({ ...timing }),
			updateTiming: (options: OptionalEffectTiming = {}): void => {
				Object.assign(timing, options);
			}
		},
		persist: (): void => {},
		play: (): void => {},
		pause: (): void => {},
		cancel: (): void => {},
		commitStyles: (): void => {}
	} as unknown as Animation;
};

export const createFakeElement = (): Element =>
	Object.assign(new EventTarget(), {
		animate: createFakeAnimation
	}) as unknown as Element;
