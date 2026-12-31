// Give the page the same colours as the map. CC0-1.0.
export function pagePalette({ sky, ground, text, note, line }) {
	const css = document.documentElement.style;
	css.setProperty("--sky", sky);
	css.setProperty("--ground", ground);
	css.setProperty("--text", text);
	css.setProperty("--note", note);
	css.setProperty("--line", line);
}
