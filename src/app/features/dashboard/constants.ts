import { IDashboardInitialState } from "./interface";

export const initialDashboardState: IDashboardInitialState = {
    isLoading: false,
    loadFailed: false,
    userName: "",
    blitz: null,
    airRank: null,
    lastMockTestDetails: null,
    recommendations: {
        weakTopics: [],
        suggestedResources: [],
        nextSteps: [],
    },
    strengthAreas: [],
    needsImprovementAreas: [],
    recentMockTests: [],
    comparison: null,
    coach: null,
    activeAttempt: null,
    whatToDoNext: [],
}
