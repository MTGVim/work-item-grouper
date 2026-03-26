#!/usr/bin/env node

const fs = require("node:fs");
const path = require("node:path");

const inputPath = process.argv[2] || "my-works.raw";
const inputDir = path.dirname(inputPath);
const inputBaseName = path.basename(inputPath, path.extname(inputPath));
const outputPath =
  process.argv[3] ||
  path.join(inputDir, "output", `${inputBaseName}.normalized.json`);

function splitCompositeTag(tag) {
  return tag
    .split(/\s*[+/]\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function normalizeTag(tag) {
  return tag.replace(/\s+/g, " ").trim();
}

function normalizeTitle(title) {
  return title.replace(/\s+/g, " ").trim();
}

function parseLine(line, lineNumber) {
  const match = line.match(/^PM-(\d{5}):\s*(.*)$/);
  if (!match) {
    return {
      raw: line,
      lineNumber,
      parseError: "Line does not match expected PM format",
    };
  }

  const [, number, body] = match;
  let rest = body;
  const rawTags = [];

  while (true) {
    const tagMatch = rest.match(/^\[([^\]]+)\]\s*/);
    if (!tagMatch) {
      break;
    }
    rawTags.push(normalizeTag(tagMatch[1]));
    rest = rest.slice(tagMatch[0].length);
  }

  const title = normalizeTitle(rest);
  const atomicTags = rawTags.flatMap(splitCompositeTag).map(normalizeTag);
  const tagSet = [...new Set(atomicTags)];

  return {
    id: `PM-${number}`,
    number,
    lineNumber,
    raw: line,
    rawTags,
    tags: tagSet,
    title,
  };
}

function buildOutput(text) {
  const originalLines = text
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.length > 0);
  const repairedText = text.replace(/(?<!\n)(PM-\d{5}:)/g, "\n$1").replace(/^\n/, "");
  const repairedLines = repairedText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const parsedLines = repairedLines.map((line, index) => parseLine(line, index + 1));
  const invalidLines = parsedLines.filter((entry) => entry.parseError);

  const itemsById = new Map();
  const duplicateIds = new Map();

  for (const entry of parsedLines) {
    if (entry.parseError) {
      continue;
    }

    if (!itemsById.has(entry.id)) {
      itemsById.set(entry.id, entry);
      continue;
    }

    if (!duplicateIds.has(entry.id)) {
      duplicateIds.set(entry.id, [itemsById.get(entry.id)]);
    }
    duplicateIds.get(entry.id).push(entry);
  }

  const items = [...itemsById.values()].sort((a, b) => a.id.localeCompare(b.id));
  const titleGroups = new Map();

  for (const item of items) {
    const key = item.title;
    if (!titleGroups.has(key)) {
      titleGroups.set(key, []);
    }
    titleGroups.get(key).push(item.id);
  }

  const relatedTitleGroups = [...titleGroups.entries()]
    .filter(([, ids]) => ids.length > 1)
    .map(([title, ids]) => ({ title, ids: ids.sort() }))
    .sort((a, b) => a.title.localeCompare(b.title, "ko"));

  const tagCounts = new Map();
  for (const item of items) {
    for (const tag of item.tags) {
      tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
    }
  }

  return {
    source: {
      inputPath: path.resolve(inputPath),
      outputPath: path.resolve(outputPath),
    },
    stats: {
      originalLineCount: originalLines.length,
      repairedLineCount: repairedLines.length,
      uniqueItemCount: items.length,
      duplicateIdCount: duplicateIds.size,
      duplicateInstanceCount: [...duplicateIds.values()].reduce(
        (total, duplicates) => total + duplicates.length - 1,
        0,
      ),
      relatedTitleGroupCount: relatedTitleGroups.length,
      invalidLineCount: invalidLines.length,
    },
    duplicateIds: [...duplicateIds.entries()]
      .map(([id, entries]) => ({
        id,
        count: entries.length,
        lines: entries.map((entry) => entry.lineNumber),
        title: entries[0].title,
      }))
      .sort((a, b) => a.id.localeCompare(b.id)),
    relatedTitleGroups,
    tagCounts: [...tagCounts.entries()]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, "ko")),
    invalidLines,
    items,
  };
}

const raw = fs.readFileSync(inputPath, "utf8");
const output = buildOutput(raw);

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, `${JSON.stringify(output, null, 2)}\n`);

console.log(`Wrote ${output.stats.uniqueItemCount} items to ${outputPath}`);
