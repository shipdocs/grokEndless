/**
 * Story Decomposer Agent
 * Breaks down stories into scene prompts using Grok reasoning
 */

import { grokReasoningService } from '../services/grok-reasoning.service';
import { logger } from '../utils/logger';
import type { ScenePrompt, StoryBreakdown } from '../types';

export class StoryDecomposerAgent {
  /**
   * Decompose a story into scene prompts
   */
  async decomposeStory(
    story: string,
    seedImage?: Buffer
  ): Promise<{ breakdown: StoryBreakdown; prompts: ScenePrompt[] }> {
    logger.info('Story Decomposer: Decomposing story', {
      storyLength: story.length,
      hasSeedImage: !!seedImage,
    });

    // Decompose story into scenes
    const decomposition = await grokReasoningService.decomposeStory(story, {
      targetSceneCount: 5,
      genre: 'cinematic',
    });

    // Generate prompts for each scene
    const prompts: ScenePrompt[] = [];

    for (const scene of decomposition.scenes) {
      const prompt = await this.generateScenePrompt(scene, decomposition.visualStyle || 'cinematic');
      if (seedImage && scene.number === 1) {
        // Use seed image for first scene
        prompt.references = seedImage ? ['seed_image'] : [];
      }
      prompts.push(prompt);
    }

    const breakdown: StoryBreakdown = {
      id: `story-${Date.now()}`,
      title: 'Generated Story',
      premise: story.substring(0, 200),
      genre: decomposition.visualStyle || 'drama',
      tone: 'engaging',
      targetAudience: 'general',
      estimatedDuration: decomposition.totalDuration,
      sceneCount: decomposition.scenes.length,
      scenes: decomposition.scenes.map(s => ({
        sceneNumber: s.number,
        title: s.title,
        summary: s.description,
        duration: s.estimatedDuration,
        location: s.setting,
        timeOfDay: 'morning' as const,
        characters: s.characters,
        actions: s.beats,
        emotionalTone: s.mood,
        pacing: 'medium' as const,
        visualElements: s.visualNotes ? [s.visualNotes] : [],
        transitionToNext: 'cut',
      })),
      characters: decomposition.characters.map(name => ({
        name,
        role: 'protagonist',
        description: `${name} character`,
      })),
      plotPoints: [],
      narrativeArc: {
        setup: decomposition.narrativeArc.setup,
        incitingIncident: 'Events unfold',
        risingAction: [],
        climax: 'Climax',
        fallingAction: [],
        resolution: decomposition.narrativeArc.resolution,
      },
      visualStyle: {
        aesthetic: decomposition.visualStyle || 'cinematic',
        colorPalette: [],
        lightingStyle: 'natural',
        cameraStyle: 'cinematic',
      },
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    logger.info('Story Decomposer: Decomposition complete', {
      sceneCount: prompts.length,
    });

    return { breakdown, prompts };
  }

  /**
   * Generate a single scene prompt
   */
  private async generateScenePrompt(
    scene: any,
    style: string
  ): Promise<ScenePrompt> {
    const refined = await grokReasoningService.refinePrompt(
      `${scene.description}. ${scene.beats.join('. ')}`,
      {
        targetDuration: scene.estimatedDuration,
        style,
      }
    );

    return {
      sceneNumber: scene.number,
      primaryPrompt: refined.prompt,
      negativePrompt: refined.negativePrompt || '',
      styleInstructions: style,
      cameraDirectives: 'Medium shot, cinematic',
      lightingSpec: 'Natural',
      colorPalette: [],
      aspectRatio: refined.aspectRatio || '16:9',
      duration: refined.duration || 10,
      quality: 'high',
      technicalParams: {
        fps: 24,
        resolution: '720p',
      },
      references: [],
    };
  }

  /**
   * Estimate scene count from story
   */
  async estimateSceneCount(story: string): Promise<number> {
    const wordCount = story.split(/\s+/).length;
    return Math.max(3, Math.min(10, Math.ceil(wordCount / 100)));
  }

  /**
   * Integrate seed image into prompts
   */
  async integrateSeedImage(
    scenes: ScenePrompt[],
    seedImage: Buffer
  ): Promise<ScenePrompt[]> {
    logger.info('Story Decomposer: Integrating seed image');

    if (scenes.length > 0) {
      scenes[0].references = ['seed_image'];
    }

    return scenes;
  }
}

export const storyDecomposerAgent = new StoryDecomposerAgent();
