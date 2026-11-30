import { ArticleBiasAIInput, ArticleBiasAIResponse, IArticleBiasAIProvider } from '../../application/contracts/IArticleBiasAIProvider';

export class DisabledArticleBiasAIProvider implements IArticleBiasAIProvider {
  readonly providerName = 'disabled';
  readonly modelName = null;

  getPromptDescriptors() {
    return {
      primaryPrompt: null,
      relatedPrompts: [],
    };
  }

  async analyzeArticle(_input: ArticleBiasAIInput): Promise<ArticleBiasAIResponse> {
    throw new Error(
      'Proveedor IA no disponible por configuración o por el presupuesto global de 4 EUR.'
    );
  }
}
