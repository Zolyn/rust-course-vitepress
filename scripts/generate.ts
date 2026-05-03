import fs from 'node:fs/promises';
import process from 'node:process';
import { dirname } from 'node:path';
import { remark } from 'remark';
import { Link, List, ListItem, Paragraph, Text } from 'mdast';
import AdmZip from 'adm-zip';
import { DefaultTheme } from 'vitepress';

interface Context {
    parent: DefaultTheme.SidebarItem
    sectionNumber: number[]
    sectionLevel: number
}

await fs.rm('./src', { recursive: true, force: true });

const UPSTREAM_ZIP = './upstream.zip';

const upstremExists = await fs.exists(UPSTREAM_ZIP)

if (upstremExists) {
    await fs.rm(UPSTREAM_ZIP, { force: true });
    await fs.rm('./rust-course-main', { recursive: true, force: true });
}

const resp  = await fetch('https://github.com/sunface/rust-course/archive/refs/heads/main.zip')

await Bun.write(UPSTREAM_ZIP, resp);

const zip = new AdmZip(UPSTREAM_ZIP);

zip.extractEntryTo( 'rust-course-main/src/', '.', true, true);

const summary_path = "./rust-course-main/src/SUMMARY.md";
const summary_file = await fs.readFile(summary_path);

const root = remark().parse(summary_file);

const sidebar: DefaultTheme.SidebarItem[] = [];

let section_number_major = 0;

const files: string[] = [];

const processLink = ({ sectionNumber, parent }: Context, e: Link, has_items: boolean) => {
    let title = (e.children[0] as Text).value;

    if (sectionNumber.length) {
        title = `${sectionNumber.join('.')}. ${title}`;
    }

    parent.items!.push({
        text: title,
        link: e.url ? '/' + e.url.replace('.md', '') : undefined,
        items: has_items ? [] : undefined,
        collapsed: has_items
    });

    if (e.url) {
        files.push('/' + e.url);
    }
}

const processParagraph = (ctx: Context, e: Paragraph, has_list_sibling: boolean = false) => {
    for (const child of e.children) {
        if (child.type === 'link') {
            processLink(ctx, child, has_list_sibling);
        }
    }
}

const processListItem = (ctx: Context, e: ListItem) => {
    const { parent, sectionNumber, sectionLevel } = ctx;

    const [paragraph, node] = e.children;

    const has_list_sibling = node && node.type === 'list';

    processParagraph(ctx, paragraph as Paragraph, has_list_sibling);

    if (has_list_sibling) {
        processList({
            parent: parent.items!.at(-1)!,
            sectionNumber,
            sectionLevel: sectionLevel + 1
        }, node);
    }
}

const processList = (ctx: Context, e: List) => {
    for (const i in e.children) {
        const child = e.children[i];
        let num = parseInt(i) + 1;

        if (ctx.sectionLevel === 1) {
            section_number_major += 1;
            num = section_number_major;
        }

        const sectionNumber = [...ctx.sectionNumber, num];

        processListItem({
            ...ctx,
            sectionNumber,
        }, child);
    }
}

for (const child of root.children) {
    if (child.type === 'heading') {
        sidebar.push({
            text: (child.children[0] as Text).value,
            items: []
        });

        continue
    }

    if (child.type === 'paragraph') {
        processParagraph({
            parent: sidebar.at(-1)!,
            sectionNumber: [],
            sectionLevel: 1
        }, child);

        continue
    }

    if (child.type === 'thematicBreak') {
        if (sidebar.at(-1)!.items!.length) {
            sidebar.push({
                items: []
            });
        }

        continue
    }

    if (child.type === 'list') {
        processList({
            parent: sidebar.at(-1)!,
            sectionNumber: [],
            sectionLevel: 1
        }, child);
        continue
    }

    if (child.type === 'html') {
        continue
    }

    console.error('Unknown node type:', child.type);
    process.exit(1);
}

Bun.write('.vitepress/sidebar.json', JSON.stringify(sidebar, null, 2));

for (const file of files) {
    const dir = './src' + dirname(file);

    if (!(await fs.exists(dir))) {
        await fs.mkdir(dir, { recursive: true });
    }

    await fs.copyFile('./rust-course-main/src' + file, './src' + file);
}

await fs.copyFile('./index.md', './src/index.md');
