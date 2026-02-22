import ffmpeg from 'fluent-ffmpeg';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Video processing service using fluent-ffmpeg
 * Handles video segment extraction, frame sampling, concatenation, and more
 */
export class VideoProcessor {
  private readonly logger: (message: string) => void;

  constructor(logger?: (message: string) => void) {
    this.logger = logger || console.log;
  }

  /**
   * Extract a portion of video from startSecond for specified duration
   * @param inputPath - Path to input video file
   * @param outputPath - Path where the extracted segment will be saved
   * @param startSecond - Start time in seconds (e.g., 7 for starting at 7th second)
   * @param duration - Duration of the segment in seconds (e.g., 3 for 3 seconds)
   */
  async extractSegment(
    inputPath: string,
    outputPath: string,
    startSecond: number,
    duration: number
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      this.ensureDirectoryExists(outputPath);

      this.logger(
        `Extracting segment: ${inputPath} -> ${outputPath} (start: ${startSecond}s, duration: ${duration}s)`
      );

      ffmpeg(inputPath)
        .setStartTime(startSecond)
        .setDuration(duration)
        .outputOptions('-c:v', 'libx264') // Re-encode for compatibility
        .outputOptions('-c:a', 'aac')
        .outputOptions('-strict', 'experimental')
        .on('start', (commandLine) => {
          this.logger(`FFmpeg command: ${commandLine}`);
        })
        .on('end', () => {
          this.logger(`Segment extraction completed: ${outputPath}`);
          resolve();
        })
        .on('error', (err, stdout, stderr) => {
          this.logger(`Error extracting segment: ${err.message}`);
          this.logger(`FFmpeg stderr: ${stderr}`);
          reject(
            new Error(
              `Failed to extract segment from ${inputPath}: ${err.message}`
            )
          );
        })
        .save(outputPath);
    });
  }

  /**
   * Extract N frames evenly sampled from a video
   * @param videoPath - Path to input video file
   * @param outputDir - Directory where frames will be saved
   * @param count - Number of frames to extract
   * @returns Array of file paths to extracted frames
   */
  async extractFrames(
    videoPath: string,
    outputDir: string,
    count: number
  ): Promise<string[]> {
    return new Promise((resolve, reject) => {
      this.ensureDirectoryExists(outputDir);

      this.logger(
        `Extracting ${count} frames from ${videoPath} to ${outputDir}`
      );

      const framePaths: string[] = [];

      ffmpeg(videoPath)
        .on('start', (commandLine) => {
          this.logger(`FFmpeg command: ${commandLine}`);
        })
        .on('end', () => {
          this.logger(`Frame extraction completed: ${count} frames extracted`);
          resolve(framePaths);
        })
        .on('error', (err, stdout, stderr) => {
          this.logger(`Error extracting frames: ${err.message}`);
          this.logger(`FFmpeg stderr: ${stderr}`);
          reject(
            new Error(`Failed to extract frames from ${videoPath}: ${err.message}`)
          );
        })
        .on('codecData', (data) => {
          // Calculate duration and frame positions
          const duration = typeof data.duration === 'number'
            ? data.duration
            : typeof data.duration === 'string'
            ? parseFloat(data.duration)
            : 0;
          this.logger(`Video duration: ${duration}s`);

          // Sample frames evenly throughout the video
          const interval = duration / (count + 1);

          for (let i = 1; i <= count; i++) {
            const timestamp = interval * i;
            const framePath = path.join(
              outputDir,
              `frame_${String(i).padStart(4, '0')}.jpg`
            );
            framePaths.push(framePath);

            // Extract frame at timestamp
            ffmpeg(videoPath)
              .setStartTime(timestamp)
              .setDuration(0.1) // Very short duration to capture single frame
              .frames(1)
              .size('?x1080') // Scale to 1080p height, maintain aspect ratio
              .outputOptions('-q:v', '2') // High quality JPEG
              .save(framePath)
              .on('error', (err) => {
                this.logger(`Warning: Failed to extract frame ${i}: ${err.message}`);
              });
          }
        })
        .format('jpg') // Just need codec info, won't actually save
        .save(path.join(outputDir, 'dummy.jpg')); // This won't actually be used
    });
  }

  /**
   * Extract N frames evenly sampled from a video using ffmpeg select filter
   * More efficient approach for frame extraction
   * @param videoPath - Path to input video file
   * @param outputDir - Directory where frames will be saved
   * @param count - Number of frames to extract
   * @returns Array of file paths to extracted frames
   */
  async extractFramesOptimized(
    videoPath: string,
    outputDir: string,
    count: number
  ): Promise<string[]> {
    return new Promise((resolve, reject) => {
      this.ensureDirectoryExists(outputDir);

      this.logger(
        `Extracting ${count} frames (optimized) from ${videoPath} to ${outputDir}`
      );

      // First get the video duration
      this.getVideoDuration(videoPath)
        .then((duration) => {
          const framePaths: string[] = [];
          const interval = duration / (count + 1);

          // Create promises for each frame extraction
          const framePromises: Promise<void>[] = [];

          for (let i = 1; i <= count; i++) {
            const timestamp = interval * i;
            const framePath = path.join(
              outputDir,
              `frame_${String(i).padStart(4, '0')}.jpg`
            );
            framePaths.push(framePath);

            const framePromise = new Promise<void>((frameResolve, frameReject) => {
              ffmpeg(videoPath)
                .setStartTime(timestamp)
                .frames(1)
                .outputOptions('-q:v', '2') // High quality JPEG
                .outputOptions('-vf', 'scale=1280:-1') // Scale to 720p equivalent
                .on('end', () => frameResolve())
                .on('error', (err) => {
                  this.logger(
                    `Warning: Failed to extract frame at ${timestamp}s: ${err.message}`
                  );
                  frameReject(err);
                })
                .save(framePath);
            });

            framePromises.push(framePromise);
          }

          // Wait for all frames to be extracted
          Promise.all(framePromises)
            .then(() => {
              this.logger(`Frame extraction completed: ${count} frames extracted`);
              resolve(framePaths);
            })
            .catch((err) => {
              reject(
                new Error(`Failed to extract some frames from ${videoPath}: ${err.message}`)
              );
            });
        })
        .catch((err) => {
          reject(
            new Error(`Failed to get video duration for frame extraction: ${err.message}`)
          );
        });
    });
  }

  /**
   * Concatenate multiple video clips into one video file
   * Uses FFmpeg concat demuxer for efficient concatenation
   * @param clips - Array of paths to video clips to concatenate
   * @param outputPath - Path where the concatenated video will be saved
   */
  async concatenateClips(clips: string[], outputPath: string): Promise<void> {
    return new Promise((resolve, reject) => {
      if (clips.length === 0) {
        reject(new Error('No clips provided for concatenation'));
        return;
      }

      this.ensureDirectoryExists(outputPath);
      this.logger(`Concatenating ${clips.length} clips into ${outputPath}`);

      // Create a temporary file list for concat demuxer
      const tempDir = path.dirname(outputPath);
      const concatListPath = path.join(tempDir, 'concat_list.txt');

      // Create the concat list file content
      const concatListContent = clips
        .map((clip) => {
          // Escape single quotes in file paths and wrap in single quotes
          const escapedPath = clip.replace(/'/g, "'\\''");
          return `file '${escapedPath}'`;
        })
        .join('\n');

      // Write the concat list to a temporary file
      fs.writeFile(concatListPath, concatListContent, (err) => {
        if (err) {
          reject(new Error(`Failed to create concat list: ${err.message}`));
          return;
        }

        this.logger(`Concat list created: ${concatListPath}`);

        ffmpeg()
          .input(concatListPath)
          .inputOptions('-f', 'concat')
          .inputOptions('-safe', '0')
          .outputOptions('-c:v', 'libx264')
          .outputOptions('-c:a', 'aac')
          .outputOptions('-strict', 'experimental')
          .on('start', (commandLine) => {
            this.logger(`FFmpeg command: ${commandLine}`);
          })
          .on('end', () => {
            // Clean up temporary concat list file
            fs.unlink(concatListPath, (unlinkErr) => {
              if (unlinkErr) {
                this.logger(
                  `Warning: Failed to delete temporary concat list: ${unlinkErr.message}`
                );
              }
            });
            this.logger(`Concatenation completed: ${outputPath}`);
            resolve();
          })
          .on('error', (err, stdout, stderr) => {
            // Clean up temporary concat list file on error
            fs.unlink(concatListPath, (unlinkErr) => {
              if (unlinkErr) {
                this.logger(
                  `Warning: Failed to delete temporary concat list: ${unlinkErr.message}`
                );
              }
            });
            this.logger(`Error concatenating clips: ${err.message}`);
            this.logger(`FFmpeg stderr: ${stderr}`);
            reject(new Error(`Failed to concatenate clips: ${err.message}`));
          })
          .save(outputPath);
      });
    });
  }

  /**
   * Get the duration of a video file in seconds
   * @param filePath - Path to video file
   * @returns Duration in seconds
   */
  async getVideoDuration(filePath: string): Promise<number> {
    return new Promise((resolve, reject) => {
      this.logger(`Getting video duration for: ${filePath}`);

      ffmpeg.ffprobe(filePath, (err, metadata) => {
        if (err) {
          this.logger(`Error getting video duration: ${err.message}`);
          reject(
            new Error(`Failed to get duration for ${filePath}: ${err.message}`)
          );
          return;
        }

        const duration = metadata.format.duration || 0;
        this.logger(`Video duration: ${duration}s`);
        resolve(duration);
      });
    });
  }

  /**
   * Extract the last N seconds from a video
   * Convenience method that calculates start time and calls extractSegment
   * @param videoPath - Path to input video file
   * @param outputPath - Path where the extracted segment will be saved
   * @param seconds - Number of seconds from the end to extract
   */
  async extractLastSeconds(
    videoPath: string,
    outputPath: string,
    seconds: number
  ): Promise<void> {
    this.logger(`Extracting last ${seconds} seconds from ${videoPath}`);

    try {
      const duration = await this.getVideoDuration(videoPath);

      // Calculate start time (ensure we don't start before the video begins)
      const startSecond = Math.max(0, duration - seconds);

      // If the video is shorter than the requested seconds, extract the whole video
      const actualDuration = Math.min(seconds, duration);

      this.logger(
        `Extracting from ${startSecond}s for ${actualDuration}s (total video: ${duration}s)`
      );

      await this.extractSegment(videoPath, outputPath, startSecond, actualDuration);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unknown error occurred';
      throw new Error(`Failed to extract last ${seconds} seconds: ${message}`);
    }
  }

  /**
   * Extract the first N seconds from a video
   * Convenience method for extracting from the beginning
   * @param videoPath - Path to input video file
   * @param outputPath - Path where the extracted segment will be saved
   * @param seconds - Number of seconds from the start to extract
   */
  async extractFirstSeconds(
    videoPath: string,
    outputPath: string,
    seconds: number
  ): Promise<void> {
    this.logger(`Extracting first ${seconds} seconds from ${videoPath}`);

    try {
      const duration = await this.getVideoDuration(videoPath);
      const actualDuration = Math.min(seconds, duration);

      await this.extractSegment(videoPath, outputPath, 0, actualDuration);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unknown error occurred';
      throw new Error(`Failed to extract first ${seconds} seconds: ${message}`);
    }
  }

  /**
   * Get video metadata including dimensions, codec, duration, etc.
   * @param filePath - Path to video file
   * @returns Video metadata object
   */
  async getVideoMetadata(filePath: string): Promise<{
    duration: number;
    width: number;
    height: number;
    videoCodec: string;
    audioCodec: string;
    fps: number;
  }> {
    return new Promise((resolve, reject) => {
      this.logger(`Getting video metadata for: ${filePath}`);

      ffmpeg.ffprobe(filePath, (err, metadata) => {
        if (err) {
          this.logger(`Error getting video metadata: ${err.message}`);
          reject(
            new Error(`Failed to get metadata for ${filePath}: ${err.message}`)
          );
          return;
        }

        const videoStream = metadata.streams.find(
          (stream) => stream.codec_type === 'video'
        );
        const audioStream = metadata.streams.find(
          (stream) => stream.codec_type === 'audio'
        );

        const result = {
          duration: metadata.format.duration || 0,
          width: videoStream?.width || 0,
          height: videoStream?.height || 0,
          videoCodec: videoStream?.codec_name || 'unknown',
          audioCodec: audioStream?.codec_name || 'unknown',
          fps: this.parseFrameRate(videoStream?.r_frame_rate || '0/1'),
        };

        this.logger(`Video metadata: ${JSON.stringify(result, null, 2)}`);
        resolve(result);
      });
    });
  }

  /**
   * Convert video to a different format
   * @param inputPath - Path to input video file
   * @param outputPath - Path where the converted video will be saved
   * @param format - Target format (e.g., 'mp4', 'avi', 'mov')
   */
  async convertVideo(
    inputPath: string,
    outputPath: string,
    format: string
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      this.ensureDirectoryExists(outputPath);

      this.logger(`Converting ${inputPath} to ${format} format: ${outputPath}`);

      ffmpeg(inputPath)
        .format(format)
        .outputOptions('-c:v', 'libx264')
        .outputOptions('-c:a', 'aac')
        .outputOptions('-strict', 'experimental')
        .on('start', (commandLine) => {
          this.logger(`FFmpeg command: ${commandLine}`);
        })
        .on('end', () => {
          this.logger(`Video conversion completed: ${outputPath}`);
          resolve();
        })
        .on('error', (err, stdout, stderr) => {
          this.logger(`Error converting video: ${err.message}`);
          this.logger(`FFmpeg stderr: ${stderr}`);
          reject(
            new Error(
              `Failed to convert ${inputPath} to ${format}: ${err.message}`
            )
          );
        })
        .save(outputPath);
    });
  }

  /**
   * Resize video to specified dimensions
   * @param inputPath - Path to input video file
   * @param outputPath - Path where the resized video will be saved
   * @param width - Target width (use -1 to maintain aspect ratio)
   * @param height - Target height (use -1 to maintain aspect ratio)
   */
  async resizeVideo(
    inputPath: string,
    outputPath: string,
    width: number,
    height: number
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      this.ensureDirectoryExists(outputPath);

      this.logger(
        `Resizing ${inputPath} to ${width}x${height}: ${outputPath}`
      );

      ffmpeg(inputPath)
        .size(`${width === -1 ? '?' : width}x${height === -1 ? '?' : height}`)
        .outputOptions('-c:v', 'libx264')
        .outputOptions('-c:a', 'aac')
        .outputOptions('-strict', 'experimental')
        .on('start', (commandLine) => {
          this.logger(`FFmpeg command: ${commandLine}`);
        })
        .on('end', () => {
          this.logger(`Video resize completed: ${outputPath}`);
          resolve();
        })
        .on('error', (err, stdout, stderr) => {
          this.logger(`Error resizing video: ${err.message}`);
          this.logger(`FFmpeg stderr: ${stderr}`);
          reject(
            new Error(`Failed to resize ${inputPath}: ${err.message}`)
          );
        })
        .save(outputPath);
    });
  }

  /**
   * Clean up temporary files in a directory
   * @param directory - Directory to clean up
   * @param pattern - File pattern to match (e.g., '*.tmp', 'frame_*.jpg')
   */
  async cleanupTempFiles(
    directory: string,
    pattern: string = '*'
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      this.logger(`Cleaning up temporary files in ${directory} matching ${pattern}`);

      const glob = require('glob');
      const tempFiles = glob(path.join(directory, pattern), { sync: true });

      let deletedCount = 0;
      let errors = 0;

      tempFiles.forEach((file: string) => {
        fs.unlink(file, (err) => {
          if (err) {
            errors++;
            this.logger(`Warning: Failed to delete ${file}: ${err.message}`);
          } else {
            deletedCount++;
          }
        });
      });

      this.logger(
        `Cleanup completed: ${deletedCount} files deleted, ${errors} errors`
      );
      resolve();
    });
  }

  /**
   * Ensure the directory for a file path exists, create if not
   * @param filePath - File path that needs a directory
   */
  private ensureDirectoryExists(filePath: string): void {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      this.logger(`Creating directory: ${dir}`);
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  /**
   * Parse frame rate from "num/den" format
   */
  private parseFrameRate(frameRate: string): number {
    const [num, den] = frameRate.split('/').map(Number);
    if (den && den !== 0) {
      return num / den;
    }
    return num || 0;
  }
}

// Export a singleton instance
export const videoProcessor = new VideoProcessor();
