import type { Page, PageProgram } from '#lib/layout/types.ts';

/** The page that program `file` opens, with the link, or `undefined` if no page has it. */
export function linkOf(pages: Page[], file: string) {
	for (const page of pages) {
		const program = page.programs?.find((program) => program.file === file);
		if (program) return { page, program };
	}
}

/**
 * Links `program` to page `id`, or changes its link there. A program opens only one page, so its
 * link to another page goes away.
 */
export const linkProgram = (pages: Page[], id: string, program: PageProgram): Page[] =>
	pages.map((page) => {
		const linked = page.programs?.some(({ file }) => file === program.file);
		if (page.id !== id) return linked ? unlinked(page, program.file) : page;
		const programs = linked
			? page.programs!.map((p) => (p.file === program.file ? program : p))
			: [...(page.programs ?? []), program];
		return { ...page, programs };
	});

export const unlinkProgram = (pages: Page[], id: string, file: string): Page[] =>
	pages.map((page) => (page.id === id ? unlinked(page, file) : page));

const unlinked = (page: Page, file: string): Page => ({
	...page,
	programs: page.programs?.filter((program) => program.file !== file)
});
