// packages/themes/index.ts
var e = () => ({
	mode: "dark",
	density: "normal",
	height: 32,
	radius: 6,
	accent: "#6d8cf0",
	dots: !1,
	source: !1,
	surfaces: {},
	font: "sans",
	fontSize: 13,
	weight: 400,
	borderWidth: 1,
	borderColor: "",
	borderOpacity: 100,
	shadow: "medium",
	finish: "flat",
	motion: "normal"
}), t = (t = "dark") => ({
	...e(),
	mode: t,
	accent: "#d81b3c",
	dots: !0,
	radius: 12,
	weight: 500,
	borderColor: t === "dark" ? "#30313c" : "#e0e2e8",
	font: "brand",
	finish: "tactile",
	shadow: t === "dark" ? "medium" : "soft",
	surfaces: t === "dark" ? {
		app: "#0b0c10",
		panel: "#15161d",
		card: "#1c1e27",
		control: "#252834"
	} : {
		app: "#fff7f8",
		panel: "#ffffff",
		card: "#ffffff",
		control: "#fff5f6"
	}
}), n = [
	"tiktoolsDark",
	"tiktoolsLight",
	"default",
	"remakeLight",
	"compact",
	"emerald",
	"warmLight",
	"highContrast",
	"midnight",
	"graphite",
	"ocean",
	"violetNight",
	"rosewood",
	"forest",
	"ember",
	"terminal",
	"paper",
	"porcelain",
	"mint",
	"lavender",
	"roseQuartz",
	"sandstone",
	"steel",
	"highContrastLight"
], r = [
	"#d81b3c",
	"#6d8cf0",
	"#7c3aed",
	"#eab308",
	"#10b981",
	"#0ea5e9",
	"#c2410c"
];
function i(n) {
	switch (n) {
		case "tiktoolsDark": return t("dark");
		case "tiktoolsLight": return t("light");
		case "default": return e();
		case "remakeLight": return {
			...e(),
			mode: "light",
			accent: "#5b52d6"
		};
		case "compact": return {
			...e(),
			density: "compact"
		};
		case "emerald": return {
			...e(),
			accent: "#10b981",
			radius: 10,
			surfaces: {
				app: "#0f1c17",
				panel: "#16261f",
				card: "#1d3329",
				control: "#243d31"
			},
			borderColor: "#3c6b58",
			borderOpacity: 80,
			shadow: "soft"
		};
		case "warmLight": return {
			...e(),
			mode: "light",
			accent: "#c2410c",
			radius: 12,
			surfaces: {
				app: "#f7f1e8",
				panel: "#fffaf3",
				card: "#ffffff",
				control: "#fff5e8"
			},
			borderColor: "#d9c7b2",
			borderOpacity: 90,
			shadow: "soft"
		};
		case "highContrast": return {
			...e(),
			accent: "#facc15",
			radius: 2,
			borderWidth: 2,
			borderColor: "#ffffff",
			borderOpacity: 70,
			shadow: "none",
			weight: 500
		};
		case "midnight": return {
			...e(),
			mode: "dark",
			accent: "#7dd3fc",
			density: "normal",
			radius: 8,
			shadow: "medium",
			font: "sans",
			finish: "flat",
			motion: "normal",
			borderColor: "#405778",
			surfaces: {
				app: "#090f1b",
				panel: "#111b2d",
				card: "#19273b",
				control: "#23334b"
			}
		};
		case "graphite": return {
			...e(),
			mode: "dark",
			accent: "#a3a3a3",
			density: "compact",
			radius: 4,
			shadow: "none",
			font: "sans",
			finish: "flat",
			motion: "fast",
			borderColor: "#505050",
			surfaces: {
				app: "#111111",
				panel: "#1d1d1d",
				card: "#252525",
				control: "#303030"
			}
		};
		case "ocean": return {
			...e(),
			mode: "dark",
			accent: "#22d3ee",
			density: "normal",
			radius: 10,
			shadow: "soft",
			font: "sans",
			finish: "flat",
			motion: "normal",
			borderColor: "#326b78",
			surfaces: {
				app: "#071b23",
				panel: "#0e2b36",
				card: "#153d4a",
				control: "#20515d"
			}
		};
		case "violetNight": return {
			...e(),
			mode: "dark",
			accent: "#c4b5fd",
			density: "normal",
			radius: 12,
			shadow: "medium",
			font: "sans",
			finish: "flat",
			motion: "normal",
			borderColor: "#654c82",
			surfaces: {
				app: "#180e26",
				panel: "#251937",
				card: "#322344",
				control: "#403054"
			}
		};
		case "rosewood": return {
			...e(),
			mode: "dark",
			accent: "#f9a8d4",
			density: "normal",
			radius: 9,
			shadow: "soft",
			font: "sans",
			finish: "flat",
			motion: "normal",
			borderColor: "#784955",
			surfaces: {
				app: "#210f17",
				panel: "#301a24",
				card: "#412431",
				control: "#503040"
			}
		};
		case "forest": return {
			...e(),
			mode: "dark",
			accent: "#bef264",
			density: "compact",
			radius: 5,
			shadow: "none",
			font: "sans",
			finish: "flat",
			motion: "fast",
			borderColor: "#506b43",
			surfaces: {
				app: "#111b10",
				panel: "#202d1c",
				card: "#293b24",
				control: "#354b2e"
			}
		};
		case "ember": return {
			...e(),
			mode: "dark",
			accent: "#fb923c",
			density: "normal",
			radius: 8,
			shadow: "soft",
			font: "sans",
			finish: "tactile",
			motion: "normal",
			borderColor: "#7c5336",
			surfaces: {
				app: "#21130c",
				panel: "#302016",
				card: "#402c20",
				control: "#503a2a"
			}
		};
		case "terminal": return {
			...e(),
			mode: "dark",
			accent: "#4ade80",
			density: "compact",
			radius: 1,
			shadow: "none",
			font: "mono",
			finish: "flat",
			motion: "none",
			borderColor: "#365b42",
			surfaces: {
				app: "#080d0a",
				panel: "#101a13",
				card: "#16241b",
				control: "#1c2e23"
			}
		};
		case "paper": return {
			...e(),
			mode: "light",
			accent: "#315c94",
			density: "normal",
			radius: 3,
			shadow: "none",
			font: "serif",
			finish: "flat",
			motion: "fast",
			borderColor: "#c2c4b9",
			surfaces: {
				app: "#f1f1ed",
				panel: "#fafaf7",
				card: "#ffffff",
				control: "#eeefea"
			}
		};
		case "porcelain": return {
			...e(),
			mode: "light",
			accent: "#146aa3",
			density: "spacious",
			radius: 12,
			shadow: "soft",
			font: "sans",
			finish: "flat",
			motion: "normal",
			borderColor: "#b6cbd9",
			surfaces: {
				app: "#eef5f9",
				panel: "#f8fcff",
				card: "#ffffff",
				control: "#e7f0f6"
			}
		};
		case "mint": return {
			...e(),
			mode: "light",
			accent: "#047857",
			density: "normal",
			radius: 10,
			shadow: "soft",
			font: "sans",
			finish: "flat",
			motion: "normal",
			borderColor: "#a5cdb7",
			surfaces: {
				app: "#eaf5ef",
				panel: "#f4fcf7",
				card: "#ffffff",
				control: "#e4f1e9"
			}
		};
		case "lavender": return {
			...e(),
			mode: "light",
			accent: "#6d28d9",
			density: "normal",
			radius: 12,
			shadow: "soft",
			font: "sans",
			finish: "flat",
			motion: "normal",
			borderColor: "#c5b8dc",
			surfaces: {
				app: "#f1edf9",
				panel: "#faf7ff",
				card: "#ffffff",
				control: "#ede5f7"
			}
		};
		case "roseQuartz": return {
			...e(),
			mode: "light",
			accent: "#be185d",
			density: "spacious",
			radius: 14,
			shadow: "soft",
			font: "sans",
			finish: "flat",
			motion: "normal",
			borderColor: "#ddbbc8",
			surfaces: {
				app: "#f9edf0",
				panel: "#fff8fa",
				card: "#ffffff",
				control: "#f5e4ea"
			}
		};
		case "sandstone": return {
			...e(),
			mode: "light",
			accent: "#92400e",
			density: "normal",
			radius: 5,
			shadow: "none",
			font: "serif",
			finish: "flat",
			motion: "fast",
			borderColor: "#c7b18e",
			surfaces: {
				app: "#f4e9d6",
				panel: "#fcf4e5",
				card: "#fffaf0",
				control: "#efe2cd"
			}
		};
		case "steel": return {
			...e(),
			mode: "light",
			accent: "#334e68",
			density: "compact",
			radius: 3,
			shadow: "soft",
			font: "sans",
			finish: "flat",
			motion: "fast",
			borderColor: "#a7b8c4",
			surfaces: {
				app: "#e7edf0",
				panel: "#f3f6f8",
				card: "#ffffff",
				control: "#e0e8ed"
			}
		};
		case "highContrastLight": return {
			...e(),
			mode: "light",
			accent: "#1d4ed8",
			density: "normal",
			radius: 2,
			shadow: "none",
			font: "sans",
			finish: "flat",
			motion: "none",
			borderColor: "#000000",
			surfaces: {
				app: "#ffffff",
				panel: "#ffffff",
				card: "#ffffff",
				control: "#f5f5f5"
			},
			borderWidth: 2,
			weight: 500
		};
	}
}
function a(t) {
	if (!t || typeof t != "object" || Array.isArray(t)) throw Error("Configuración inválida");
	let n = t, r = e();
	if (Object.keys(n).some((e) => !Object.hasOwn(r, e))) throw Error("Propiedad desconocida");
	let i = {
		...r,
		...n
	}, a = (e, t) => t.includes(e), o = (e, t, n) => typeof e == "number" && Number.isInteger(e) && e >= t && e <= n, s = (e) => typeof e == "string" && /^#[0-9a-f]{6}$/i.test(e);
	if (!a(i.mode, [
		"dark",
		"light",
		"system"
	]) || !a(i.density, [
		"compact",
		"normal",
		"spacious",
		"custom"
	]) || !o(i.height, 24, 48) || !o(i.radius, 0, 24) || !s(i.accent) || typeof i.dots != "boolean" || typeof i.source != "boolean" || !a(i.font, [
		"sans",
		"brand",
		"mono",
		"serif"
	]) || !o(i.fontSize, 12, 18) || !a(i.weight, [
		400,
		500,
		600
	]) || !o(i.borderWidth, 0, 3) || !(i.borderColor === "" || s(i.borderColor)) || !o(i.borderOpacity, 0, 100) || !a(i.shadow, [
		"none",
		"soft",
		"medium",
		"raised"
	]) || !a(i.finish, ["flat", "tactile"]) || !a(i.motion, [
		"none",
		"fast",
		"normal"
	])) throw Error("Valor de apariencia inválido");
	if (!i.surfaces || typeof i.surfaces != "object" || Array.isArray(i.surfaces) || Object.entries(i.surfaces).some(([e, t]) => ![
		"app",
		"panel",
		"card",
		"control"
	].includes(e) || !s(t))) throw Error("Superficie inválida");
	if (i.surfaces = { ...i.surfaces }, !g(i.surfaces)) throw Error("Superficies incompatibles");
	return i;
}
function o(e) {
	let t = /^#[\da-f]{6}$/i.test(e) ? e : "#6d8cf0";
	return [
		1,
		3,
		5
	].map((e) => Number.parseInt(t.slice(e, e + 2), 16));
}
function s(e) {
	return `#${e.map((e) => Math.round(e).toString(16).padStart(2, "0")).join("")}`;
}
function c(e) {
	let t = e.map((e) => {
		let t = e / 255;
		return t <= .04045 ? t / 12.92 : ((t + .055) / 1.055) ** 2.4;
	});
	return .2126 * t[0] + .7152 * t[1] + .0722 * t[2];
}
function l(e, t) {
	let [n, r] = [c(e), c(t)].sort((e, t) => t - e);
	return (n + .05) / (r + .05);
}
function u(e, t, n) {
	return e.map((e) => Math.round(e + (t - e) * n));
}
function d(e, t, n) {
	return e.map((e, r) => Math.round(e + (t[r] - e) * n));
}
function f(e, t, n) {
	for (let r = 0; r <= 1; r += .01) {
		let i = d(t, e, r);
		if (l(i, t) >= n) return s(i);
	}
	return s(e);
}
function p(e) {
	return [
		0,
		1,
		2
	].map((t) => e.reduce((e, n) => e + n[t], 0) / e.length);
}
function m(e, t, n) {
	let r = p(t);
	for (let i = 0; i <= 1; i += .01) {
		let a = d(r, e, i);
		if (t.every((e) => l(a, e) >= n)) return s(a);
	}
	return s(e);
}
function h(e) {
	let t = [
		0,
		0,
		0
	], n = [
		255,
		255,
		255
	], r = Math.min(...e.map((e) => l(t, e))), i = Math.min(...e.map((e) => l(n, e)));
	return r >= i ? {
		color: t,
		score: r
	} : {
		color: n,
		score: i
	};
}
function g(e) {
	let t = Object.values(e).map(o);
	return !t.length || h(t).score >= 4.5;
}
function _(e, t) {
	let n = t.length === 1 ? l([
		255,
		255,
		255
	], t[0]) >= l([
		0,
		0,
		0
	], t[0]) ? [
		255,
		255,
		255
	] : [
		0,
		0,
		0
	] : h(t).color, r = n[0];
	for (let n = 0; n <= 100; n++) {
		let i = u(e, r, n / 100);
		if (t.every((e) => l(i, e) >= 4.5)) return s(i);
	}
	return s(n);
}
function v(e, t = "dark") {
	let n = {
		compact: {
			heights: [
				22,
				26,
				30
			],
			padding: 6,
			spaces: [
				2,
				3,
				4,
				6,
				9,
				12,
				16
			]
		},
		normal: {
			heights: [
				28,
				32,
				38
			],
			padding: 10,
			spaces: [
				2,
				4,
				6,
				8,
				12,
				16,
				24
			]
		},
		spacious: {
			heights: [
				34,
				40,
				46
			],
			padding: 14,
			spaces: [
				3,
				6,
				8,
				12,
				16,
				20,
				32
			]
		},
		custom: {
			heights: [
				Math.max(20, e.height - 4),
				e.height,
				e.height + 6
			],
			padding: Math.round(e.height * .3),
			spaces: [
				2,
				4,
				6,
				8,
				12,
				16,
				24
			]
		}
	}[e.density], r = o(e.accent), i = s(r), a = c(r) > .179 ? "#000000" : "#ffffff", l = a === "#000000" ? 255 : 0, p = s(u(r, l, .12)), g = s(u(r, l, .2)), v = {
		sans: "'Segoe UI', system-ui, sans-serif",
		brand: "'Public Sans', 'Segoe UI', system-ui, sans-serif",
		mono: "Consolas, 'Courier New', monospace",
		serif: "Georgia, serif"
	}[e.font], y = {
		none: "none",
		soft: "0 2px 6px rgb(0 0 0 / 15%)",
		medium: "0 4px 14px rgb(0 0 0 / 35%)",
		raised: "0 8px 24px rgb(0 0 0 / 45%)"
	}[e.shadow], b = {
		none: [
			0,
			0,
			0
		],
		fast: [
			40,
			80,
			120
		],
		normal: [
			80,
			160,
			240
		]
	}[e.motion], x = e.borderColor || (t === "dark" ? "#3f4350" : "#c9cfdb"), S = o(x), C = s(d(S, t === "dark" ? [
		255,
		255,
		255
	] : [
		0,
		0,
		0
	], t === "dark" ? .14 : .17)), w = s(d(S, t === "dark" ? [
		27,
		29,
		35
	] : [
		255,
		255,
		255
	], t === "dark" ? .4 : .55)), T = !!e.borderColor || e.borderOpacity !== 100, E = e.surfaces.panel ?? e.surfaces.card ?? e.surfaces.control ?? e.surfaces.app, D = E ? o(E) : null, O = e.surfaces.app ?? (D ? s(D) : void 0), k = e.surfaces.panel ?? (D ? s(D) : void 0), A = e.surfaces.card ?? (D ? s(d(D, [
		255,
		255,
		255
	], .07)) : void 0), j = e.surfaces.control ?? (D ? s(d(D, [
		255,
		255,
		255
	], .14)) : void 0), M = O ? o(O) : null, N = k ? o(k) : null, P = A ? o(A) : null, F = j ? o(j) : null, I = [
		M,
		N,
		P,
		F
	].filter((e) => !!e), L = I.length ? h(I) : null;
	if (L && L.score < 4.5) throw Error("Superficies incompatibles");
	let R = L ? s(L.color) : "", z = L ? m(L.color, I, 7) : "", B = L ? m(L.color, I, 4.5) : "", V = L ? m(L.color, I, 3) : "", H = L?.color ?? null, U = N && H ? s(d(N, H, .07)) : "", W = N && H ? s(d(N, H, .08)) : "", G = _(r, I.length ? I : [o(t === "dark" ? "#24272e" : "#ffffff")]), K = A ?? k, q = F ? o(c(F) < .18 ? "#ffffff" : "#000000") : null, J = F && q ? s(d(F, q, .1)) : "", Y = F ? s(d(F, [
		0,
		0,
		0
	], c(F) < .18 ? .22 : .2)) : "", X = s(d(r, [
		255,
		255,
		255
	], t === "dark" ? .18 : .72)), Z = o(X), Q = o(c(Z) < .18 ? "#ffffff" : "#000000"), $ = t === "dark" ? s(d(r, [
		255,
		255,
		255
	], .55)) : i, ee = f(Q, Z, 4.5), te = e.finish === "tactile", ne = s(d(S, [
		0,
		0,
		0
	], t === "dark" ? .35 : .2)), re = te ? {
		"--button-highlight": t === "dark" ? "rgb(255 255 255 / 16%)" : "rgb(255 255 255 / 72%)",
		"--button-depth": "3px",
		"--button-depth-active": "1px",
		"--button-side": ne,
		"--button-drop": t === "dark" ? "0 10px 16px -10px rgb(0 0 0 / 55%)" : "0 10px 16px -10px rgb(24 32 56 / 18%)"
	} : {};
	return {
		"--control-height-sm": `${n.heights[0]}px`,
		"--control-height-md": `${n.heights[1]}px`,
		"--control-height-lg": `${n.heights[2]}px`,
		"--control-padding-x": `${n.padding}px`,
		...Object.fromEntries(n.spaces.map((e, t) => [`--space-${t + 1}`, `${e}px`])),
		"--radius-sm": `${e.radius / 2}px`,
		"--radius-md": `${e.radius}px`,
		"--radius-lg": `${e.radius}px`,
		"--focus-ring": "0 0 0 1px var(--color-border-focus)",
		"--color-bg-selected": i,
		"--color-bg-selected-hover": p,
		"--color-accent": i,
		"--color-accent-hover": p,
		"--color-accent-active": g,
		"--color-text-accent": G,
		"--color-text-on-accent": a,
		"--color-text-on-selection": a,
		"--color-border-focus": G,
		"--color-border-selected": i,
		"--color-profile-active-bg": X,
		"--color-profile-active-border": i,
		"--color-profile-active-bar": $,
		"--color-profile-active-muted": ee,
		"--font-family": v,
		"--font-size-xs": `${e.fontSize - 2}px`,
		"--font-size-sm": `${e.fontSize - 1}px`,
		"--font-size-md": `${e.fontSize}px`,
		"--font-size-lg": `${e.fontSize + 2}px`,
		"--font-weight-regular": String(e.weight),
		"--border-width": `${e.borderWidth}px`,
		"--color-border": `color-mix(in srgb, ${x} ${e.borderOpacity}%, transparent)`,
		...T ? {
			"--color-border-strong": `color-mix(in srgb, ${C} ${e.borderOpacity}%, transparent)`,
			"--color-border-subtle": `color-mix(in srgb, ${w} ${e.borderOpacity}%, transparent)`
		} : {},
		"--shadow-popup": y,
		...re,
		"--duration-fast": `${b[0]}ms`,
		"--duration-normal": `${b[1]}ms`,
		"--duration-slow": `${b[2]}ms`,
		...O ? {
			"--color-bg-app": O,
			"--shell": O
		} : {},
		...k ? {
			"--color-bg-panel": k,
			"--rail": k,
			"--stage": k,
			"--color-bg-panel-header": U,
			"--color-bg-hover": W,
			"--color-text": R,
			"--color-text-muted": z,
			"--color-text-subtle": B,
			"--color-text-disabled": V,
			"--heading": R,
			"--muted": z
		} : {},
		...K ? { "--color-bg-overlay": K } : {},
		...A ? {
			"--color-bg-raised": A,
			"--color-bg-card": A,
			"--surface": A
		} : {},
		...j ? {
			"--color-bg-control": j,
			"--color-bg-field": j,
			"--color-bg-control-hover": J,
			"--color-bg-control-active": Y
		} : {}
	};
}
var y = [
	"--color-profile-active-bg",
	"--color-profile-active-border",
	"--color-profile-active-bar",
	"--color-profile-active-muted",
	"--color-border-strong",
	"--color-border-subtle",
	"--color-bg-panel-header",
	"--color-bg-hover",
	"--color-bg-overlay",
	"--color-bg-control-hover",
	"--color-bg-control-active",
	"--color-text-subtle",
	"--color-text-disabled"
];
function b(e, t, n) {
	return `/* remake-theme:${JSON.stringify({
		theme: n,
		settings: t
	})} */\n` + Object.entries(e).map(([e, t]) => `${e}: ${t};`).join("\n");
}
function x(e, t) {
	let n = { ...v(e, t) };
	for (let e of y) delete n[e];
	if (e.surfaces.panel) {
		let t = c(o(e.surfaces.panel)) < .18 ? "#ffffff" : "#000000";
		n["--color-text-muted"] = t, n["--heading"] = t, n["--muted"] = t;
	}
	return n;
}
function S(e, t) {
	let n = a(e);
	return b(v(n, t), n, t);
}
function C(e) {
	let t = /^\/\* remake-theme:(\{[^\n]*\}) \*\/\n/.exec(e);
	if (!t) throw Error("CSS de apariencia no reconocido");
	let n = JSON.parse(t[1]);
	if (n.theme !== "dark" && n.theme !== "light") throw Error("Tema inválido");
	let r = n.theme, i = a(n.settings), s = v(i, r), c = x(i, r), l = _(o(i.accent), [o(s["--color-bg-panel"] ?? (r === "dark" ? "#24272e" : "#ffffff"))]), u = (e) => ({
		...e,
		"--color-text-accent": l,
		"--color-border-focus": l
	}), d = (e) => {
		let { "--color-text-on-selection": t, ...n } = e;
		return n;
	};
	if (!(/* @__PURE__ */ new Set([
		b(s, i, r),
		b(d(s), i, r),
		b(c, i, r),
		b(d(c), i, r),
		b(u(s), i, r),
		b(d(u(s)), i, r),
		b(u(c), i, r),
		b(d(u(c)), i, r)
	])).has(e.trim())) throw Error("CSS de apariencia modificado");
	return i;
}
export { r as appearanceAccentColors, i as appearancePreset, n as appearancePresetIds, v as appearanceTokens, e as defaultAppearance, S as exportAppearanceCss, C as importAppearanceCss, a as parseAppearance, t as tikToolsAppearance };
