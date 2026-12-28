import {useMemo} from 'react';
import {interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {ACCENT} from './style';
import type {TimedScene, Word} from './types';

const MAX_WORDS = 4;

/** Short phrases that break at punctuation, pauses and scene cuts. */
export const paginate = (scenes: TimedScene[], maxChars: number): Word[][] => {
	const pages: Word[][] = [];
	for (const scene of scenes) {
		let page: Word[] = [];
		for (const word of scene.words) {
			const last = page[page.length - 1];
			const chars = page.reduce((n, w) => n + w.text.length + 1, 0) + word.text.length;
			if (last && (page.length >= MAX_WORDS || chars > maxChars || /[.,!?;:…—]$/.test(last.text) || word.start - last.end > 0.4)) {
				pages.push(page);
				page = [];
			}
			page.push(word);
		}
		if (page.length) pages.push(page);
	}
	return pages;
};

export const Captions: React.FC<{scenes: TimedScene[]}> = ({scenes}) => {
	const frame = useCurrentFrame();
	const {fps, width, height} = useVideoConfig();
	const vertical = height > width;
	const pages = useMemo(() => paginate(scenes, vertical ? 17 : 34), [scenes, vertical]);
	const sec = frame / fps;

	const index = pages.findLastIndex((p) => p[0].start <= sec + 0.04);
	if (index < 0) return null;
	const page = pages[index];
	if (sec > page[page.length - 1].end + 0.35) return null;

	return (
		<div
			style={{
				position: 'absolute',
				left: '6%',
				right: '6%',
				bottom: vertical ? '23%' : '8%',
				display: 'flex',
				flexWrap: 'wrap',
				justifyContent: 'center',
				gap: vertical ? '4px 30px' : '4px 24px',
				font: `900 ${vertical ? 78 : 62}px/1.12 Montserrat, sans-serif`,
				textTransform: 'uppercase',
				color: '#fff',
				WebkitTextStroke: '12px #0a0d14',
				paintOrder: 'stroke fill',
				textShadow: '0 8px 26px rgba(0,0,0,.55)',
			}}
		>
			{page.map((w, i) => {
				const since = sec - w.start;
				const next = page[i + 1];
				const active = since >= -0.04 && (!next || sec < next.start - 0.04);
				const pop = interpolate(since, [-0.04, 0.07, 0.2], [0.82, 1.12, 1], {
					extrapolateLeft: 'clamp',
					extrapolateRight: 'clamp',
				});
				return (
					<span
						key={i}
						style={{
							transform: `scale(${pop}) translateY(${(1 - Math.min(1, pop)) * 40}px)`,
							opacity: since < -0.04 ? 0.35 : 1,
							color: active ? ACCENT : '#fff',
						}}
					>
						{w.text}
					</span>
				);
			})}
		</div>
	);
};
