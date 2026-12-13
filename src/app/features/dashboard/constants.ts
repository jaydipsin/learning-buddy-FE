import { IDashboardInitialState } from "./interface";

export const initialDashboardState: IDashboardInitialState = {
    isLoading: false,
    loadFailed: false,
    userName: "",
    airRank: 0,
    lastMockTestDetails: null,
    recommendations: {
        weakTopics: [],
        suggestedResources: [],
        nextSteps: [],
    },
    strengthAreas: [],
    needsImprovementAreas: [],
    recentMockTests: [],
    onGoingMockTest: null,
    whatToDoNext: [],
}
