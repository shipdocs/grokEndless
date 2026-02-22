/**
 * Quality Controller Agent
 * Validates video quality and checks for story completion
 */

import { logger } from '../utils/logger';
import type { VideoResult, StoryState, ValidationResult, ScenePrompt, Result, VisionAnalysis } from '../types';

export class QualityControllerAgent {
  /**
   * Validate a scene for quality control
   * This is the main method used by the Director
   */
  async validateScene(
    sceneNumber: number,
    videoResult: VideoResult,
    scenePrompt: ScenePrompt
  ): Promise<Result<{
    approved: boolean;
    overallScore: number;
    reason?: string;
    analysis?: VisionAnalysis;
  }>> {
    try {
      logger.info('Quality Controller: Validating scene', {
        sceneNumber,
        videoId: videoResult.id,
      });

      // Validate the clip
      const validationResult = await this.validateClip(videoResult);

      // Additional scene-specific validation
      const issues: string[] = [...validationResult.issues];

      // Check prompt adherence (basic check)
      if (!videoResult.url) {
        issues.push('No video URL available for analysis');
      }

      const overallScore = validationResult.score;
      const approved = validationResult.isValid && overallScore >= 0.7;

      logger.info('Quality Controller: Scene validation complete', {
        sceneNumber,
        approved,
        overallScore,
        issueCount: issues.length,
      });

      return {
        success: true,
        data: {
          approved,
          overallScore,
          reason: approved ? undefined : issues.join('; '),
          analysis: undefined,  // Will be populated by vision analyst in future
        },
      };
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      logger.error('Quality Controller: Scene validation failed', {
        sceneNumber,
        error: err.message,
      });
      return { success: false, error: err };
    }
  }

  /**
   * Validate a video clip
   */
  async validateClip(videoResult: VideoResult): Promise<ValidationResult> {
    logger.info('Quality Controller: Validating clip', {
      videoId: videoResult.id,
      duration: videoResult.duration,
    });

    const issues: string[] = [];

    // Check duration
    if (videoResult.duration < 5) {
      issues.push('Video too short');
    }
    if (videoResult.duration > 15) {
      issues.push('Video too long');
    }

    // Check URL
    if (!videoResult.url) {
      issues.push('No video URL provided');
    }

    const isValid = issues.length === 0;

    logger.info('Quality Controller: Validation complete', {
      isValid,
      issueCount: issues.length,
    });

    return {
      isValid,
      issues,
      score: isValid ? 1.0 : 0.5,
    };
  }

  /**
   * Check content moderation status
   */
  async checkContentModeration(videoUrl: string): Promise<boolean> {
    logger.info('Quality Controller: Checking moderation', { videoUrl });

    // For now, assume all content passes
    // In production, this would call a moderation API
    return true;
  }

  /**
   * Estimate generation cost
   */
  async estimateCost(clipDuration: number, resolution: string): Promise<number> {
    // Rough estimation: $0.01 per second at 720p
    const baseRate = 0.01;
    const resolutionMultiplier = resolution === '720p' ? 1.0 : 0.5;
    return clipDuration * baseRate * resolutionMultiplier;
  }

  /**
   * Assess if story should naturally conclude
   */
  async assessStoryCompleteness(storyState: StoryState): Promise<{
    isComplete: boolean;
    confidence: number;
  }> {
    logger.info('Quality Controller: Assessing story completeness', {
      plotPoints: storyState.plotPoints?.length || 0,
    });

    const plotPoints = storyState.plotPoints || [];
    const hasClimax = plotPoints.some(p => p.type === 'climax');
    const hasResolution = plotPoints.some(p => p.type === 'resolution');

    // Story is complete if it has climax and resolution
    const isComplete = hasClimax && hasResolution;
    const confidence = isComplete ? 0.9 : 0.3;

    logger.info('Quality Controller: Story assessment', {
      isComplete,
      confidence,
    });

    return { isComplete, confidence };
  }
}

export const qualityControllerAgent = new QualityControllerAgent();
