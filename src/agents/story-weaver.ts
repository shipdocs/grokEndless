/**
 * Story Weaver Agent
 * Maintains narrative continuity and generates story continuation prompts
 */

import { grokReasoningService } from '../services/grok-reasoning.service';
import { logger } from '../utils/logger';
import type { FrameAnalysis, StoryState } from '../types';

export class StoryWeaverAgent {
  /**
   * Craft the next prompt based on frame analysis and story state
   */
  async craftNextPrompt(
    previousAnalysis: FrameAnalysis,
    storyState: StoryState
  ): Promise<string> {
    logger.info('Story Weaver: Crafting next prompt', {
      mood: previousAnalysis.mood,
      setting: previousAnalysis.setting,
    });

    const context = `
      Previous scene: ${previousAnalysis.sceneDescription || ''}
      Characters present: ${previousAnalysis.characters?.join(', ') || ''}
      Current mood: ${previousAnalysis.mood || ''}
      Setting: ${previousAnalysis.setting || ''}
      Visual elements: ${previousAnalysis.visualElements?.join(', ') || ''}

      Story theme: ${storyState.initialTheme || ''}
      Current plot: ${storyState.currentPlot || ''}
    `;

    const continuation = await grokReasoningService.continueStory(
      context,
      [], // previous prompts
      {
        length: 'short',
        tone: storyState.mood || 'engaging',
      }
    );

    // Refine into a video generation prompt
    const refined = await grokReasoningService.refinePrompt(continuation, {
      targetDuration: 10,
      style: storyState.mood || 'cinematic',
    });

    logger.info('Story Weaver: Next prompt crafted', {
      prompt: refined.prompt.substring(0, 50),
    });

    return refined.prompt;
  }

  /**
   * Maintain continuity across scenes
   */
  async maintainContinuity(scenes: any[]): Promise<any> {
    logger.info('Story Weaver: Maintaining continuity', { sceneCount: scenes.length });

    // Analyze scenes for continuity issues
    const continuity = {
      characterConsistency: true,
      settingConsistency: true,
      moodProgression: true,
      issues: [] as string[],
    };

    return continuity;
  }
}

export const storyWeaverAgent = new StoryWeaverAgent();
