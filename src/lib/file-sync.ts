import { parseWorkspaceExport } from "./storage";
import type { WorkspaceExport } from "@/types/kanban";

type PickerWindow = Window & {
  showOpenFilePicker(options: object): Promise<FileSystemFileHandle[]>;
  showSaveFilePicker(options: object): Promise<FileSystemFileHandle>;
};

export function canLinkFile() {
  return (
    typeof window !== "undefined" &&
    "showOpenFilePicker" in window &&
    "showSaveFilePicker" in window
  );
}

export async function linkFile(create: boolean) {
  const browser = window as unknown as PickerWindow;
  const options = {
    types: [{ description: "Kanban backup", accept: { "application/json": [".json"] } }],
  };
  const handle = create
    ? await browser.showSaveFilePicker({ ...options, suggestedName: "kanban-sync.json" })
    : (await browser.showOpenFilePicker(options))[0];
  const text = await (await handle.getFile()).text();
  if (create && text) throw new Error("Choose a new empty file or open the existing backup.");
  if (!create) parseWorkspaceExport(JSON.parse(text));
  return { handle, text };
}

export type LinkedFile = Awaited<ReturnType<typeof linkFile>>;

export async function pushFile(file: LinkedFile, data: WorkspaceExport) {
  if (!data.boards.length) throw new Error("Create a board before writing to the file.");
  if (file.text !== (await (await file.handle.getFile()).text())) {
    throw new Error("The file changed. Review and load the newer copy before saving.");
  }
  const text = JSON.stringify(data, null, 2);
  const writer = await file.handle.createWritable();
  try {
    await writer.write(text);
    await writer.close();
  } catch (error) {
    await writer.abort().catch(() => {});
    throw error;
  }
  return { handle: file.handle, text };
}
