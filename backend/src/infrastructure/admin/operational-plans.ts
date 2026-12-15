import { active } from '../../../../tools/local/admin-operations.cjs';
import { USER_PLANS } from '../../config/constants';

export function operationalPlans() {
  if (process.env.VERITY_LOCAL_PERSISTENT !== 'true') return { version:'monthly-constants/v1', ...USER_PLANS };
  const {version,policy} = active().view();
  return {
    version: 'monthly-local/' + version,
    FREE: { monthlyAnalysisLimit:policy.freeAnalysis, monthlyChatLimit:policy.freeChat },
    PRO: { monthlyAnalysisLimit:policy.premiumAnalysis, monthlyChatLimit:policy.premiumChat },
  };
}
