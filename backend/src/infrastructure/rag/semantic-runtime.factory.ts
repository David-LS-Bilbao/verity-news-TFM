import type { PrismaClient } from '@prisma/client';
import { AnswerFromEvidenceUseCase } from '../../application/use-cases/answer-from-evidence.usecase';
import { DisabledSemanticRetrieval, SemanticEvidenceService } from '../../application/services/semantic-evidence.service';
import { GeminiSentenceEvidenceAdapter } from '../external/gemini-sentence-evidence.adapter';
import { RagObservability } from './rag-observability';
import { AIObservabilityService } from '../observability/ai-observability.service';
import { TokenAndCostService } from '../observability/token-and-cost.service';
import { PromptRegistryService } from '../observability/prompt-registry.service';
import { Sha256EvidenceFingerprinter } from '../security/sha256-evidence-fingerprinter';
import { ParallelEmbeddingIndex } from './parallel-embedding-index';
import { ParallelSemanticContextAdapter } from './parallel-semantic-context.adapter';
import { BudgetedRagGateway } from './budgeted-rag.gateway';
import { LocalTestBudgetAdapter } from './local-test-budget.adapter';
/** No retired-model fallback. Shared paid runtime remains closed without an approved budget. */
export function createSemanticRuntime(prisma: PrismaClient, aiEnabled: boolean, env: Record<string,string|undefined> = process.env) {
 const mode = env.VERITY_SEMANTIC_MODE ?? 'off';
 if (!['off','parallel'].includes(mode)) throw new Error('Invalid semantic read mode');
 if (!aiEnabled || mode === 'off' || !env.GEMINI_API_KEY || !env.VERITY_LOCAL_AI_TEST_BUDGET) return new DisabledSemanticRetrieval();
 const budget = new LocalTestBudgetAdapter(env);
 const observability = new RagObservability(new AIObservabilityService(prisma,env), new TokenAndCostService(prisma), new PromptRegistryService(prisma));
 const gateway = new BudgetedRagGateway({apiKey:env.GEMINI_API_KEY,budget,observability});
 const adapter = new GeminiSentenceEvidenceAdapter(gateway);
 const answers = new AnswerFromEvidenceUseCase(adapter,adapter,new Sha256EvidenceFingerprinter(),10000);
 return new SemanticEvidenceService(new ParallelSemanticContextAdapter(new ParallelEmbeddingIndex(prisma)),gateway,answers,observability);
}
