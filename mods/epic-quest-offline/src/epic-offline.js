/**
 * Epic Quest Offline Support
 * 
 * Provides local implementations for epic quest operations when offline.
 * This allows epic quests to work without server connection by using
 * the local book (Ime) and eGe (Y8) classes.
 */

// Wait for Z (NOe) and Y8 (eGe) to be available
(function() {
    let initAttempts = 0;
    const maxAttempts = 100;
    
    function tryInit() {
        if (typeof Z !== 'undefined' && Z.book && typeof Y8 !== 'undefined') {
            initEpicOffline();
            return;
        }
        
        initAttempts++;
        if (initAttempts < maxAttempts) {
            setTimeout(tryInit, 50);
        } else {
            console.warn('[Epic Offline] Failed to initialize - Z or Y8 not available');
        }
    }
    
    function initEpicOffline() {
        // Add missing epic methods to the book (Ime class) if they don't exist
        if (!Z.book.epicTake) {
            Z.book.epicTake = function(questId, stage) {
                // Epic take - start an epic quest locally
                const epicDef = this.byId.get(questId);
                if (!epicDef) return;
                
                // Check if already active
                if (this.epics.has(questId)) return;
                
                // Start the epic
                const firstStage = epicDef.steps[0]?.id || stage || 'step_1';
                this.epics.set(questId, {
                    stage: firstStage,
                    chose: {},
                    parts: [],
                    at: this.day
                });
                this.epicLv.set(questId, epicDef.band?.floor ?? 5);
                this.mirror(epicDef);
                this.p.version++;
                
                // Notify
                if (this.onEpic) this.onEpic({ op: 'state', list: Array.from(this.epics.entries()), qp: this.qp, unlocks: [] });
            };
        }
        
        if (!Z.book.epicStep) {
            Z.book.epicStep = function(questId, stage, next) {
                // Epic step progression
                const epicState = this.epics.get(questId);
                if (!epicState) return;
                
                epicState.stage = next || stage;
                if (next) epicState.next = next;
                this.p.version++;
                
                // Notify
                if (this.onEpic) this.onEpic({ op: 'state', list: Array.from(this.epics.entries()), qp: this.qp, unlocks: [] });
            };
        }
        
        if (!Z.book.epicChoose) {
            Z.book.epicChoose = function(questId, stage, pick) {
                // Epic choice
                const epicState = this.epics.get(questId);
                if (!epicState) return;
                
                epicState.chose = epicState.chose || {};
                epicState.chose[stage] = pick;
                this.p.version++;
            };
        }
        
        if (!Z.book.epicServed) {
            Z.book.epicServed = function(data) {
                // Epic service completed (simulator, etc.)
                // Heal party and rest
                if (typeof B !== 'undefined') {
                    B.healParty();
                    B.bond.rest();
                }
                this.p.version++;
                
                if (this.onEpic) this.onEpic({ op: 'state', list: Array.from(this.epics.entries()), qp: this.qp, unlocks: [] });
            };
        }
        
        if (!Z.book.epicVote) {
            Z.book.epicVote = function(questId, stage, pick) {
                // Epic vote (choose option)
                const epicState = this.epics.get(questId);
                if (!epicState) return;
                
                epicState.chose = epicState.chose || {};
                epicState.chose[stage] = pick;
                this.p.version++;
            };
        }
        
        // Ensure Y8 has proper offline handling
        if (!Y8.receiveOriginal) {
            Y8.receiveOriginal = Y8.receive.bind(Y8);
            Y8.receive = function(message) {
                // Forward to original handler
                this.receiveOriginal(message);
            };
        }
        
        // Add epicGather handling to Y8 if missing
        if (!Y8.epicGather) {
            Y8.epicGather = function(data) {
                // Handle epic gather (group stage start)
                this.gathers.set(data.g, data);
                // Show notification
                if (typeof K !== 'undefined' && K.say) {
                    K.say([[`[heart] Epic ${data.quest || 'quest'} group stage started!`]]);
                }
            };
        }
        
        console.log('[Epic Offline] Initialized successfully - epic quests now work offline');
    }
    
    tryInit();
})();
