/**
 * Cinematographer Agent
 * Specializes in video generation using Grok Video API
 */

import {
  grokVideoService,
  VideoGenerationResponse,
} from "../services/grok-video.service";
import { logger } from "../utils/logger";
import type { VideoOptions, VideoResult, ScenePrompt, Result } from "../types";
import * as path from 'path';

export class CinematographerAgent {
  /**
   * Generate a video from a ScenePrompt
   * This is the main method used by the Director
   */
  async generateVideo(
    scenePrompt: ScenePrompt,
    seedImageUrl?: string,
  ): Promise<Result<VideoResult>> {
    try {
      logger.info("Cinematographer: Generating video from scene prompt", {
        sceneNumber: scenePrompt.sceneNumber,
        prompt: scenePrompt.primaryPrompt.substring(0, 50),
      });

      // Build video options
      const options: VideoOptions = {
        duration: scenePrompt.duration || 10,
        aspectRatio: (scenePrompt.aspectRatio as any) || "16:9",
        resolution: (scenePrompt.technicalParams?.resolution as any) || "720p",
        fps: (scenePrompt.technicalParams?.fps || 24) as 24 | 30 | 60,
        quality: scenePrompt.quality,
        imageUrl: seedImageUrl,
      };

      // Generate video
      const videoResult = await this.generateScene(
        scenePrompt.primaryPrompt,
        options,
      );

      logger.info("Cinematographer: Video generation complete", {
        sceneNumber: scenePrompt.sceneNumber,
        videoId: videoResult.id,
      });

      return { success: true, data: videoResult };
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      logger.error("Cinematographer: Video generation failed", {
        sceneNumber: scenePrompt.sceneNumber,
        error: err.message,
      });
      return { success: false, error: err };
    }
  }

  /**
   * Generate a video from a prompt
   */
  async generateScene(
    prompt: string,
    options: Partial<VideoOptions> = {},
  ): Promise<VideoResult> {
    logger.info("Cinematographer: Generating scene", {
      prompt: prompt.substring(0, 50),
    });

    const response = await grokVideoService.generate({
      prompt,
      // API supports 1-15 seconds for video duration normally. We limit to 5 here to avoid rate limits/timeout
      duration: Math.min(Math.max(options.duration || 5, 1), 15),
      
      // Known supported aspect ratios include: 16:9, 9:16, 1:1, 4:3, 3:4, 3:2, 2:3
      // We enforce standard 16:9 if a bizarre value was somehow passed
      aspectRatio: this.normalizeAspectRatio(options.aspectRatio || "16:9"),
      
      // Known supported resolutions: 720p, 480p. 
      // Some APIs might support 1080p but 720p is the safer default for generation.
      resolution: options.resolution === "1080p" ? "720p" : (options.resolution || "720p"),
      
      imageUrl: options.imageUrl,
    });

    const completed = await grokVideoService.pollUntilReady(response.id);

    if (completed.status === "failed") {
      throw new Error(`Video generation failed: ${completed.error}`);
    }

    // Convert VideoGenerationResponse to VideoResult
    const videoResult: VideoResult = await this.convertToVideoResult(
      completed,
      prompt,
      options,
    );

    logger.info("Cinematographer: Scene generated", {
      videoId: videoResult.id,
    });
    return videoResult;
  }

  /**
   * Convert VideoGenerationResponse to VideoResult
   */
  private async convertToVideoResult(
    response: VideoGenerationResponse,
    prompt: string,
    options: Partial<VideoOptions>,
  ): Promise<VideoResult> {
    // Extract video dimensions from aspect ratio
    const dimensions = this.getDimensions(options.aspectRatio || "16:9");

    // Download the video
    let localFilePath = "";
    let localUrl = response.videoUrl;
    let sizeBytes = 0;

    if (response.videoUrl) {
      try {
        const clipsDir = path.join(process.cwd(), "storage/clips");
        localFilePath = await grokVideoService.downloadVideo(
          response.videoUrl,
          {
            directory: clipsDir,
            filename: `scene_${Date.now()}_${Math.random().toString(36).substring(7)}.mp4`,
          },
        );

        // Convert to local URL for frontend
        const fileName = path.basename(localFilePath);
        localUrl = `/clips/${fileName}`;

        // Get file size
        const fs = require("fs/promises");
        const stats = await fs.stat(localFilePath);
        sizeBytes = stats.size;

        logger.info("Cinematographer: Video downloaded successfully", {
          localFilePath,
          localUrl,
        });
      } catch (err) {
        logger.error("Cinematographer: Failed to download video", {
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return {
      id: response.id,
      filePath: localFilePath,
      url: localUrl,
      duration: options.duration || 10,
      width: dimensions.width,
      height: dimensions.height,
      sizeBytes,
      createdAt: new Date(response.createdAt),
      prompt,
      options: options as VideoOptions,
      metadata: {
        model: "grok-imagine-video",
        processingTime: 0,
        success: true,
      },
    };
  }

  /**
   * Get video dimensions from aspect ratio
   */
  private getDimensions(aspectRatio: string): {
    width: number;
    height: number;
  } {
    switch (aspectRatio) {
      case "16:9": return { width: 1280, height: 720 };
      case "9:16": return { width: 720, height: 1280 };
      case "1:1":  return { width: 1024, height: 1024 };
      case "4:3":  return { width: 1024, height: 768 };
      case "3:4":  return { width: 768, height: 1024 };
      default:     return { width: 1280, height: 720 };
    }
  }

  private normalizeAspectRatio(aspectRatio: string): string {
    const validRatios = ["16:9", "9:16", "1:1", "4:3", "3:4", "3:2", "2:3"];
    return validRatios.includes(aspectRatio) ? aspectRatio : "16:9";
  }

  /**
   * Generate multiple scenes concurrently
   */
  async generateBatch(prompts: string[]): Promise<VideoResult[]> {
    logger.info("Cinematographer: Generating batch", { count: prompts.length });

    const results = await Promise.all(
      prompts.map((prompt) => this.generateScene(prompt)),
    );

    logger.info("Cinematographer: Batch complete", {
      successCount: results.length,
    });
    return results;
  }

  /**
   * Optimize video options for story impact
   */
  optimizeForStoryImpact(scene: ScenePrompt): VideoOptions {
    return {
      duration: scene.duration || 10,
      aspectRatio: (scene.aspectRatio as any) || "16:9",
      resolution: (scene.technicalParams?.resolution as any) || "720p",
      fps: (scene.technicalParams?.fps || 24) as 24 | 30 | 60,
      quality: scene.quality,
    };
  }
}

export const cinematographerAgent = new CinematographerAgent();
