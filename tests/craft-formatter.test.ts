import { describe, it, expect } from "vitest";
import {
  formatVideoNote,
  formatTimestamp,
  type CraftApiBlock,
  type AISummarySection,
} from "../lib/craft/formatter";
import type { VideoData } from "../lib/youtube/fetcher";

describe("Craft Formatter", () => {
  const mockVideoData: VideoData = {
    id: "test123",
    title: "Test Video Title",
    thumbnail: "https://i.ytimg.com/vi/test123/maxresdefault.jpg",
    duration: "10:30",
    durationSeconds: 630,
    channel: "Test Channel",
    viewCount: 1234567,
    transcript: [
      { text: "First segment", offset: 0, duration: 5 },
      { text: "Second segment", offset: 5, duration: 5 },
      { text: "Third segment", offset: 300, duration: 5 }, // 5 minutes later
      { text: "Fourth segment", offset: 305, duration: 5 },
    ],
    chapters: [],
  };

  const mockVideoDataWithChapters: VideoData = {
    ...mockVideoData,
    chapters: [
      { title: "Introduction", timestamp: 0, formattedTime: "0:00" },
      { title: "Main Topic", timestamp: 300, formattedTime: "5:00" },
      { title: "Conclusion", timestamp: 540, formattedTime: "9:00" },
    ],
  };

  describe("formatVideoNote", () => {
    it("should create a page block as main container", () => {
      const blocks = formatVideoNote(mockVideoData);

      expect(blocks.length).toBe(1);
      expect(blocks[0].type).toBe("page");
      expect(blocks[0].textStyle).toBe("card");
      expect(blocks[0].cardLayout).toBe("large");
      expect(blocks[0].markdown).toContain("Test Video Title");
    });

    it("should have nested content inside the page block", () => {
      const blocks = formatVideoNote(mockVideoData);
      const mainCard = blocks[0];

      expect(mainCard.content).toBeDefined();
      expect(mainCard.content!.length).toBeGreaterThan(5);
    });

    it("should include YouTube richUrl embed", () => {
      const blocks = formatVideoNote(mockVideoData);
      const content = blocks[0].content!;

      const richUrl = content.find((b) => b.type === "richUrl");
      expect(richUrl).toBeDefined();
      expect(richUrl?.url).toContain("test123");
      expect(richUrl?.title).toBe("Test Video Title");
    });

    it("should include metadata table", () => {
      const blocks = formatVideoNote(mockVideoData);
      const content = blocks[0].content!;

      const table = content.find((b) => b.type === "table");
      expect(table).toBeDefined();
      expect(table?.rows).toBeDefined();
      expect(table?.rows![0]).toContain("📺 Channel");
      expect(table?.rows![0]).toContain("Test Channel");
    });

    it("should include TLDR callout when provided", () => {
      const blocks = formatVideoNote(mockVideoData, {
        tldr: "This is a test TLDR",
      });
      const content = blocks[0].content!;

      const callout = content.find(
        (b) => b.type === "text" && b.decorations?.includes("callout"),
      );
      expect(callout).toBeDefined();
      expect(callout?.markdown).toContain("TLDR");
      expect(callout?.markdown).toContain("This is a test TLDR");
      expect(callout?.color).toBe("#0400ff");
    });

    it("should include AI summary toggle when provided", () => {
      const aiSummary: AISummarySection[] = [
        { title: "Overview", content: "Test overview content" },
      ];

      const blocks = formatVideoNote(mockVideoData, { aiSummary });
      const content = blocks[0].content!;

      const toggle = content.find(
        (b) =>
          b.type === "text" &&
          b.listStyle === "toggle" &&
          b.markdown?.includes("AI Summary"),
      );
      expect(toggle).toBeDefined();
      expect(toggle?.textStyle).toBe("h2");
      expect(toggle?.font).toBe("serif");
    });

    it("should include indented content under AI summary toggle", () => {
      const aiSummary: AISummarySection[] = [
        { title: "Test Section", content: "Test content" },
      ];

      const blocks = formatVideoNote(mockVideoData, { aiSummary });
      const content = blocks[0].content!;

      const indentedBlocks = content.filter((b) => b.indentationLevel === 1);
      expect(indentedBlocks.length).toBeGreaterThan(0);

      const sectionTitle = indentedBlocks.find((b) =>
        b.markdown?.includes("Test Section"),
      );
      expect(sectionTitle).toBeDefined();
    });

    it("should include page break separators", () => {
      const blocks = formatVideoNote(mockVideoData);
      const content = blocks[0].content!;

      const pageBreaks = content.filter(
        (b) => b.type === "line" && b.lineStyle === "pageBreak",
      );
      expect(pageBreaks.length).toBeGreaterThan(0);
    });

    it("should include chapters heading", () => {
      const blocks = formatVideoNote(mockVideoDataWithChapters);
      const content = blocks[0].content!;

      const chaptersHeading = content.find(
        (b) =>
          b.type === "text" &&
          b.textStyle === "h2" &&
          b.markdown?.includes("Chapters"),
      );
      expect(chaptersHeading).toBeDefined();
      expect(chaptersHeading?.font).toBe("serif");
    });

    it("should include chapter bullets with timestamps", () => {
      const blocks = formatVideoNote(mockVideoDataWithChapters);
      const content = blocks[0].content!;

      const chapterBullets = content.filter(
        (b) => b.type === "text" && b.listStyle === "bullet",
      );
      expect(chapterBullets.length).toBe(3);

      const firstChapter = chapterBullets[0];
      expect(firstChapter.markdown).toContain("Introduction");
      expect(firstChapter.markdown).toContain("0:00");
      expect(firstChapter.markdown).toContain("youtube.com/watch");
    });

    it("should include transcript card", () => {
      const blocks = formatVideoNote(mockVideoData, {
        includeFullTranscript: true,
      });
      const content = blocks[0].content!;

      const transcriptCard = content.find(
        (b) =>
          b.type === "page" &&
          b.textStyle === "card" &&
          b.cardLayout === "regular" &&
          b.markdown?.includes("Transcript"),
      );
      expect(transcriptCard).toBeDefined();
      expect(transcriptCard?.content).toBeDefined();
    });

    it("should include light separator before footer", () => {
      const blocks = formatVideoNote(mockVideoData);
      const content = blocks[0].content!;

      const lightSeparator = content.find(
        (b) => b.type === "line" && b.lineStyle === "light",
      );
      expect(lightSeparator).toBeDefined();
    });

    it("should include footer caption", () => {
      const blocks = formatVideoNote(mockVideoData);
      const content = blocks[0].content!;

      const footer = content.find(
        (b) =>
          b.type === "text" &&
          b.textStyle === "caption" &&
          b.textAlignment === "center",
      );
      expect(footer).toBeDefined();
      expect(footer?.markdown).toContain("Generated by");
      expect(footer?.markdown).toContain("Craftie");
      expect(footer?.markdown).toContain("<caption>");
    });
  });

  describe("formatTimestamp", () => {
    it("should format seconds to MM:SS", () => {
      expect(formatTimestamp(0)).toBe("0:00");
      expect(formatTimestamp(30)).toBe("0:30");
      expect(formatTimestamp(60)).toBe("1:00");
      expect(formatTimestamp(90)).toBe("1:30");
      expect(formatTimestamp(600)).toBe("10:00");
    });

    it("should format hours when needed", () => {
      expect(formatTimestamp(3661)).toBe("1:01:01");
      expect(formatTimestamp(7200)).toBe("2:00:00");
    });

    it("should pad seconds with zero", () => {
      expect(formatTimestamp(5)).toBe("0:05");
      expect(formatTimestamp(65)).toBe("1:05");
    });
  });
});
