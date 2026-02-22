/**
 * VideoProcessor Usage Examples
 *
 * This file demonstrates how to use the VideoProcessor class
 * for common video processing operations.
 */

import { videoProcessor } from './video-processor';

// Example 1: Extract a segment from a video (seconds 7-10)
async function extractSegmentExample() {
  try {
    await videoProcessor.extractSegment(
      '/path/to/input.mp4',
      '/path/to/output/segment.mp4',
      7, // Start at 7 seconds
      3  // Duration: 3 seconds (will extract seconds 7-10)
    );
    console.log('Segment extracted successfully!');
  } catch (error) {
    console.error('Failed to extract segment:', error);
  }
}

// Example 2: Extract last 3 seconds from a video
async function extractLastSecondsExample() {
  try {
    await videoProcessor.extractLastSeconds(
      '/path/to/input.mp4',
      '/path/to/output/last-3-seconds.mp4',
      3 // Extract last 3 seconds
    );
    console.log('Last seconds extracted successfully!');
  } catch (error) {
    console.error('Failed to extract last seconds:', error);
  }
}

// Example 3: Extract frames evenly sampled from video
async function extractFramesExample() {
  try {
    const framePaths = await videoProcessor.extractFramesOptimized(
      '/path/to/input.mp4',
      '/path/to/output/frames',
      10 // Extract 10 frames evenly distributed
    );
    console.log(`Extracted ${framePaths.length} frames:`);
    framePaths.forEach((path, index) => {
      console.log(`Frame ${index + 1}: ${path}`);
    });
  } catch (error) {
    console.error('Failed to extract frames:', error);
  }
}

// Example 4: Concatenate multiple clips
async function concatenateClipsExample() {
  try {
    const clips = [
      '/path/to/clip1.mp4',
      '/path/to/clip2.mp4',
      '/path/to/clip3.mp4',
    ];

    await videoProcessor.concatenateClips(
      clips,
      '/path/to/output/concatenated.mp4'
    );
    console.log('Clips concatenated successfully!');
  } catch (error) {
    console.error('Failed to concatenate clips:', error);
  }
}

// Example 5: Get video duration
async function getDurationExample() {
  try {
    const duration = await videoProcessor.getVideoDuration('/path/to/input.mp4');
    console.log(`Video duration: ${duration} seconds`);
  } catch (error) {
    console.error('Failed to get duration:', error);
  }
}

// Example 6: Get detailed video metadata
async function getMetadataExample() {
  try {
    const metadata = await videoProcessor.getVideoMetadata('/path/to/input.mp4');
    console.log('Video metadata:', metadata);
    // Output: {
    //   duration: 10.5,
    //   width: 1920,
    //   height: 1080,
    //   videoCodec: 'h264',
    //   audioCodec: 'aac',
    //   fps: 30
    // }
  } catch (error) {
    console.error('Failed to get metadata:', error);
  }
}

// Example 7: Convert video to different format
async function convertVideoExample() {
  try {
    await videoProcessor.convertVideo(
      '/path/to/input.mov',
      '/path/to/output/converted.mp4',
      'mp4'
    );
    console.log('Video converted successfully!');
  } catch (error) {
    console.error('Failed to convert video:', error);
  }
}

// Example 8: Resize video
async function resizeVideoExample() {
  try {
    // Resize to 720p, maintain aspect ratio
    await videoProcessor.resizeVideo(
      '/path/to/input.mp4',
      '/path/to/output/resized.mp4',
      -1,  // Auto-calculate width
      720  // Height = 720
    );
    console.log('Video resized successfully!');
  } catch (error) {
    console.error('Failed to resize video:', error);
  }
}

// Example 9: Clean up temporary frame files
async function cleanupExample() {
  try {
    await videoProcessor.cleanupTempFiles(
      '/path/to/output/frames',
      'frame_*.jpg'
    );
    console.log('Cleanup completed!');
  } catch (error) {
    console.error('Failed to cleanup:', error);
  }
}

// Example 10: Complete workflow - extract middle segment and get frames
async function completeWorkflowExample() {
  try {
    const inputVideo = '/path/to/input.mp4';
    const outputDir = '/path/to/output';

    // Get video duration first
    const duration = await videoProcessor.getVideoDuration(inputVideo);

    // Extract middle 3 seconds
    const startTime = Math.floor(duration / 2) - 1.5;
    const segmentPath = `${outputDir}/middle-segment.mp4`;
    await videoProcessor.extractSegment(
      inputVideo,
      segmentPath,
      startTime,
      3
    );

    // Extract 5 frames from the middle segment
    const framePaths = await videoProcessor.extractFramesOptimized(
      segmentPath,
      `${outputDir}/frames`,
      5
    );

    console.log(`Workflow completed! Extracted ${framePaths.length} frames from middle segment`);
  } catch (error) {
    console.error('Workflow failed:', error);
  }
}
