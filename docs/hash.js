// The view in the page's address: #S25000/43.0687/141.3508 (scale / latitude / longitude). CC0-1.0.
export const toHash = ({ scale, center: [lon, lat] }) => {
	const digits = Math.max(4, Math.ceil(Math.log10(4e8 / scale)));   // about one screen px
	return `#S${Math.round(scale)}/${lat.toFixed(digits)}/${lon.toFixed(digits)}`;
};
export const fromHash = (hash) => {
	const m = /^#S(\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)$/.exec(hash);
	return m && +m[1] > 0 ? { scale: +m[1], center: [+m[3], +m[2]] } : null;
};
