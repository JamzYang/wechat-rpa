/**
 * FSMState 模块单元测试
 */

import {
  FSMState,
  StateTransition,
  StateContext,
  STATE_PRIORITY,
  getPrioritizedStates,
  isValidTransition,
  getStateDescription
} from '../../../src/perception/FSMState';

describe('FSMState', () => {
  describe('FSMState enum', () => {
    test('should contain all required states', () => {
      expect(FSMState.UNKNOWN).toBe('UNKNOWN');
      expect(FSMState.ERROR).toBe('ERROR');
      expect(FSMState.WECHAT_MAIN).toBe('WECHAT_MAIN');
      expect(FSMState.CONVERSATION).toBe('CONVERSATION');
      expect(FSMState.INPUT_ACTIVE).toBe('INPUT_ACTIVE');
    });

    test('should have unique values for all states', () => {
      const values = Object.values(FSMState);
      const uniqueValues = new Set(values);
      expect(values.length).toBe(uniqueValues.size);
    });
  });

  describe('STATE_PRIORITY', () => {
    test('should have priority for all states', () => {
      const states = Object.values(FSMState);
      for (const state of states) {
        expect(STATE_PRIORITY[state]).toBeDefined();
        expect(typeof STATE_PRIORITY[state]).toBe('number');
      }
    });

    test('should have unique priorities', () => {
      const priorities = Object.values(STATE_PRIORITY);
      const uniquePriorities = new Set(priorities);
      expect(priorities.length).toBe(uniquePriorities.size);
    });

    test('should prioritize high-frequency states', () => {
      expect(STATE_PRIORITY[FSMState.CONVERSATION]).toBeLessThan(STATE_PRIORITY[FSMState.UNKNOWN]);
      expect(STATE_PRIORITY[FSMState.WECHAT_MAIN]).toBeLessThan(STATE_PRIORITY[FSMState.DESKTOP]);
    });
  });

  describe('getPrioritizedStates', () => {
    test('should return all states in priority order', () => {
      const prioritizedStates = getPrioritizedStates();
      
      expect(prioritizedStates.length).toBe(Object.keys(FSMState).length);
      
      // 验证排序是否正确
      for (let i = 1; i < prioritizedStates.length; i++) {
        const currentPriority = STATE_PRIORITY[prioritizedStates[i]];
        const previousPriority = STATE_PRIORITY[prioritizedStates[i - 1]];
        expect(currentPriority).toBeGreaterThanOrEqual(previousPriority);
      }
    });

    test('should include all FSM states', () => {
      const prioritizedStates = getPrioritizedStates();
      const allStates = Object.values(FSMState);
      
      for (const state of allStates) {
        expect(prioritizedStates).toContain(state);
      }
    });
  });

  describe('isValidTransition', () => {
    test('should allow transitions from WECHAT_MAIN to common states', () => {
      expect(isValidTransition(FSMState.WECHAT_MAIN, FSMState.CONVERSATION)).toBe(true);
      expect(isValidTransition(FSMState.WECHAT_MAIN, FSMState.SEARCH_PAGE)).toBe(true);
      expect(isValidTransition(FSMState.WECHAT_MAIN, FSMState.WECHAT_CONTACTS)).toBe(true);
    });

    test('should allow transitions from CONVERSATION to related states', () => {
      expect(isValidTransition(FSMState.CONVERSATION, FSMState.INPUT_ACTIVE)).toBe(true);
      expect(isValidTransition(FSMState.CONVERSATION, FSMState.EMOJI_PANEL)).toBe(true);
      expect(isValidTransition(FSMState.CONVERSATION, FSMState.WECHAT_MAIN)).toBe(true);
    });

    test('should allow transitions to popup states from any state', () => {
      const popupStates = [
        FSMState.POPUP_UPDATE,
        FSMState.POPUP_AD,
        FSMState.POPUP_PERMISSION,
        FSMState.POPUP_UNKNOWN
      ];

      for (const popupState of popupStates) {
        expect(isValidTransition(FSMState.WECHAT_MAIN, popupState)).toBe(true);
        expect(isValidTransition(FSMState.CONVERSATION, popupState)).toBe(true);
        expect(isValidTransition(FSMState.SEARCH_PAGE, popupState)).toBe(true);
      }
    });

    test('should allow transitions from popup states to any state', () => {
      const popupStates = [
        FSMState.POPUP_UPDATE,
        FSMState.POPUP_AD,
        FSMState.POPUP_PERMISSION,
        FSMState.POPUP_UNKNOWN
      ];

      for (const popupState of popupStates) {
        expect(isValidTransition(popupState, FSMState.WECHAT_MAIN)).toBe(true);
        expect(isValidTransition(popupState, FSMState.CONVERSATION)).toBe(true);
        expect(isValidTransition(popupState, FSMState.SEARCH_PAGE)).toBe(true);
      }
    });

    test('should allow return to WECHAT_MAIN from any state', () => {
      const allStates = Object.values(FSMState);
      
      for (const state of allStates) {
        if (state !== FSMState.WECHAT_MAIN) {
          expect(isValidTransition(state, FSMState.WECHAT_MAIN)).toBe(true);
        }
      }
    });

    test('should reject invalid transitions', () => {
      // 这些转换在当前规则下应该是无效的
      expect(isValidTransition(FSMState.SEARCH_RESULTS, FSMState.INPUT_ACTIVE)).toBe(false);
      expect(isValidTransition(FSMState.WECHAT_CONTACTS, FSMState.EMOJI_PANEL)).toBe(false);
    });
  });

  describe('getStateDescription', () => {
    test('should return Chinese descriptions for all states', () => {
      const states = Object.values(FSMState);
      
      for (const state of states) {
        const description = getStateDescription(state);
        expect(description).toBeDefined();
        expect(typeof description).toBe('string');
        expect(description.length).toBeGreaterThan(0);
      }
    });

    test('should return specific descriptions for common states', () => {
      expect(getStateDescription(FSMState.WECHAT_MAIN)).toBe('微信主页');
      expect(getStateDescription(FSMState.CONVERSATION)).toBe('对话窗口');
      expect(getStateDescription(FSMState.SEARCH_PAGE)).toBe('搜索页面');
      expect(getStateDescription(FSMState.INPUT_ACTIVE)).toBe('输入框激活');
      expect(getStateDescription(FSMState.UNKNOWN)).toBe('未知状态');
    });

    test('should handle unknown states gracefully', () => {
      // 测试不存在的状态
      const unknownState = 'INVALID_STATE' as FSMState;
      expect(getStateDescription(unknownState)).toBe('未知状态');
    });
  });

  describe('StateTransition interface', () => {
    test('should accept valid transition objects', () => {
      const transition: StateTransition = {
        from: FSMState.WECHAT_MAIN,
        to: FSMState.CONVERSATION,
        action: 'click_conversation'
      };

      expect(transition.from).toBe(FSMState.WECHAT_MAIN);
      expect(transition.to).toBe(FSMState.CONVERSATION);
      expect(transition.action).toBe('click_conversation');
    });

    test('should support optional condition function', () => {
      const transition: StateTransition = {
        from: FSMState.CONVERSATION,
        to: FSMState.INPUT_ACTIVE,
        action: 'click_input',
        condition: () => true
      };

      expect(transition.condition).toBeDefined();
      expect(typeof transition.condition).toBe('function');
      expect(transition.condition!()).toBe(true);
    });
  });

  describe('StateContext interface', () => {
    test('should accept valid context objects', () => {
      const context: StateContext = {
        currentState: FSMState.CONVERSATION,
        previousState: FSMState.WECHAT_MAIN,
        stateHistory: [FSMState.WECHAT_MAIN, FSMState.SEARCH_PAGE],
        metadata: { test: 'value' },
        timestamp: Date.now()
      };

      expect(context.currentState).toBe(FSMState.CONVERSATION);
      expect(context.previousState).toBe(FSMState.WECHAT_MAIN);
      expect(context.stateHistory).toHaveLength(2);
      expect(context.metadata.test).toBe('value');
      expect(typeof context.timestamp).toBe('number');
    });
  });
});
