import { describe, it, expect } from 'vitest';
import { extractVideoId, formatDuration, getVideoData } from '../lib/youtube/fetcher';

describe('YouTube Fetcher', () => {
  describe('extractVideoId', () => {
    it('should extract ID from standard watch URL', () => {
      expect(extractVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    });

    it('should extract ID from short URL', () => {
      expect(extractVideoId('https://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    });

    it('should extract ID from embed URL', () => {
      expect(extractVideoId('https://www.youtube.com/embed/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    });

    it('should handle URL with additional parameters', () => {
      expect(extractVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=120s')).toBe(
        'dQw4w9WgXcQ'
      );
    });

    it('should return null for invalid URL', () => {
      expect(extractVideoId('https://example.com')).toBeNull();
    });

    it('should return null for empty string', () => {
      expect(extractVideoId('')).toBeNull();
    });
  });

  describe('formatDuration', () => {
    it('should format short duration (MM:SS)', () => {
      expect(formatDuration(125)).toBe('2:05');
    });

    it('should format zero correctly', () => {
      expect(formatDuration(0)).toBe('0:00');
    });

    it('should format exactly 60 seconds', () => {
      expect(formatDuration(60)).toBe('1:00');
    });

    it('should format long duration with hours', () => {
      expect(formatDuration(3665)).toBe('1:01:05');
    });

    it('should pad single digits with zero', () => {
      expect(formatDuration(305)).toBe('5:05');
    });

    it('should handle very long durations', () => {
      expect(formatDuration(10800)).toBe('3:00:00');
    });
  });

  describe.runIf(process.env.RUN_YOUTUBE_INTEGRATION === '1')(
    'getVideoData (integration)',
    () => {
    it('should fetch real video data', async () => {
      // Using a popular video known to have transcripts
      const url = 'https://www.youtube.com/watch?v=Mus_vwhTCq0';

      const data = await getVideoData(url);

      // Verify structure
      expect(data.id).toBe('Mus_vwhTCq0');
      expect(data.title).toBeTruthy();
      expect(data.title.length).toBeGreaterThan(0);
      expect(data.channel).toBeTruthy();
      expect(data.thumbnail).toContain('https://');
      expect(data.duration).toBeTruthy();
      expect(data.transcript).toBeInstanceOf(Array);

      // Note: Transcript may be empty if captions are disabled or API is rate-limited
      // This is acceptable for the MVP - we'll handle it gracefully in the UI
      if (data.transcript.length > 0) {
        // Verify transcript segment structure if available
        const firstSegment = data.transcript[0];
        expect(firstSegment).toHaveProperty('text');
        expect(firstSegment).toHaveProperty('offset');
        expect(firstSegment).toHaveProperty('duration');
        expect(typeof firstSegment.text).toBe('string');
        expect(typeof firstSegment.offset).toBe('number');
        expect(typeof firstSegment.duration).toBe('number');
      }
    }, 15000); // 15s timeout for network request

    it('should handle private/unavailable videos gracefully', async () => {
      const url = 'https://www.youtube.com/watch?v=INVALID_ID_12345';

      await expect(getVideoData(url)).rejects.toThrow();
    }, 10000);
    },
  );
});
