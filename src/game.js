import {residentVisualOwner,residentCasSceneIds,residentCasAppearance,activeResidentActor,activeResidentEntries,isIndependentIntegratedHousehold,currentResidenceId} from './resident-registry.js';
import {sportsConversationReady} from './sports-fandom.js';
import {rememberAutonomyReason,currentAutonomyReason} from './autonomy-reason.js';
import {residentHobbyReason,acquiredHobbyInterests,removeAcquiredHobby} from './hobby-habits.js';
import {compatibleFurnitureProduct} from './furniture-products.js';
import {recordBiographySale,recordBiographyDisplay,recordBiographyHome,biographyFactKeys,BIOGRAPHY_DEFINITIONS} from './life-biography.js';
import {renderBiography} from './life-biography-ui.js';
import {familyPairFacts,FAMILY_ACTIVITIES} from './family-plans.js';
import {opportunityRows,opportunitiesEnabled,setOpportunitiesEnabled,decideOpportunity,rememberOpportunity,markNewOpportunity,unreadOpportunityActor,readOpportunityMarker} from './life-opportunities.js';
import {renderOpportunities} from './life-opportunities-ui.js';
import {PARCEL_SECTIONS,areaBuildTool,parcelCamera,balanceQuote,outdoorSectionFor,installParcelTray} from './parcel-editor-ui.js';
import {createParcelJournal} from './parcel-journal.js';
import {gardenMotionFrame} from './outdoor-character-motion.js';
import * as pc from 'playcanvas';
import {prepareGraphicsApplication,watchGraphicsContext} from './graphics-runtime.mjs';
import {readGraphicsPreference,recoverGraphicsMode,restartGraphicsPage,mountGraphicsSettings} from './graphics-settings.mjs';
import {dialogueNeedsDecision,applyDialogueDecision} from './dialogue-decision.js';
import {pickWorldRayTarget} from './world-interactions.js';
import {planPreview,planTaskIcon} from './plan-preview.js';
import {syncRecurringTasks,changeRecurringTask,recordTaskOutcome} from './recurring-tasks.js';
import {renderRecurringTaskCards} from './recurring-tasks-ui.js';
import {chooseAspiration,recordAspirationIncome} from './life-aspirations.js';
import {renderAspirationCard} from './life-aspirations-ui.js';
import {residentMoodInsight,socialReactionInsight,insightLayerPolicy} from './insight-presentation.js';
import {contextualPlacement} from './ui-layout.js';
import {createViewPopover} from './qsk-11-view-popover.js';
import {createHomeMenu} from './qsk-11-home-menu.js';
import {createRequiredChoiceFocus} from './required-choice-focus.js';
import {characterCardSnapshot,oncePerButton} from './ux05-character-ui.js';
import {createLoadingProgress} from './loading-progress.js';
import {fridgeViewModel} from './fridge-ui.js';
import {createFridgeR2UI} from './fridge-ui-dom.js';
import {registerModelCache} from './model-cache.js';
import {CAMERA_INITIAL,CAMERA_LOT_BOUNDS,wheelCamera,setCameraBuildBounds,stepCameraFocus} from './camera-controls.js';
import {createCameraGestureSession} from './camera-gestures.js';
import {sleepZzzVisible,dismissOnCanvasTap,createResidentDoubleTap} from './micro-ux.js';
import {installMobileGesturePolicy} from './mobile-gesture-policy.js?v=ux3-06-press1';
import {createViewportHealth,viewportHealthLabel,viewportHealthReport,createSleepPerformanceTrace} from './viewport-health.js';
import {UI_TOUR_STORAGE_KEY,shouldShowTour} from './ui-onboarding.js';
import {createTourUI} from './qsk-11-tour-ui.js';
import {createTimeUI} from './qsk-11-time-ui.js';
import {HUD_COMPACT_KEY,createHudPanel,mountR91Hud,mountNeedPictures} from './hud-panel.js?v=ux3-r92-portrait1';
import {readV1Save,writeV1Save} from './qsk-09-save-safety.js';
import {openIndependentStorageSession,prepareIndependentCheckpointMigration} from './independent-migration-stage.js';
import {acquireSaveLease,saveLeaseHeld,releaseSaveLease as releaseCitySaveLease,createCityNewGameSeed,captureCityMigration,prepareCityMigration,commitCityMigration} from './city/persistence-session.js';
import {createSaveRecoveryUI} from './city/recovery-ui.js';
import {createPopulationDirectory,readPopulationProfile} from './population-directory.js';
import {casCreationEnabled} from './cas-release.mjs';
import {createNativeStudioHost} from './cas-studio-host.mjs';
import {mountCharacterCreation,captureRegistryCanvas,registryPortraitKey,sharedRegistryPortraitCache} from './cas-create-ui.js?v=registry-9-ux3-r92-portrait3-save-p2c-r3-studio9';
import {captureCasPortraitCanvas,createActivePortraitHydrator} from './cas-portrait-capture.mjs?v=portrait3';
import {characterDirectory,proposeCharacterCreation,commitCharacterCreation,proposeCharacterDeletion} from './character-library.js';
import {proposeResidentAdmission,commitResidentAdmission} from './a5-admission.mjs';
import {validateV1BackupText,exportV1BackupText,commitV1Backup,backupSummary,MAX_V1_BACKUP_BYTES} from './qsk-09-backup.js';
import {createNeedTrendTracker} from './need-trends.js';
import {appendNotification} from './notification-history.js';
import {createToastUI} from './qsk-11-toast-ui.js';
import { ACTIONS, NEEDS, SAVE_KEY, AUTONOMY_WAIT_SECONDS, newGame, loadGame, chooseAction, arrive, actionDuration, mirrorActionLabel, showerActionLabel, tick, autonomousChoice, setAutonomyEnabled, advanceAutonomyWait, readableTime } from './simulation.js';
import {calendarAt,formatCalendarDay,setCurrentCalendarDate,toISODate,parseCivilDate,DEFAULT_CIVIL_DATE} from './calendar-core.js';
import {createDayNightRenderer,createWorldShadowBudget} from './day-night-render.js';
import {createInteriorMaterialPack} from './world-material-render.js';
import {createWorldContactShadows} from './world-contact-render.js';
import {createWorldColorProfile} from './world-color-render.js';
import {createCalendarUI} from './calendar-ui.js';
import {consumeCalendarReminders} from './calendar-reminders.js';
import {createCareerPhoneUI} from './career-phone-ui.js';
import {cloneCareerApplicationState,prepareCareerApplication,prepareCareerDeparture,prepareRecruitmentStep} from './career-application-command.js';
import {startPhoneCall,cancelPhoneCall} from './phone-calls.js';
import {selectSportsClub,readSportsNews} from './sports-fandom.js';
import {pendingWorkIncident} from './career-incidents.js';
import {createCareerShiftSummaryUI} from './career-shift-summary-ui.js';
import {applyWorkMoodContext} from './career-worklife.js';
import {residentWorkPhase,residentUnavailableForHome,residentAwayAtWork,
  residentWorkStatus,arriveCareerPortal,finishCareerReturn,socialCommandBlockedByWork} from './career-work.js';
import {workPresenceView} from './work-presence-ui.js';
import { findPath, nearestWalkable, isWalkable } from './navigation.js';
import {lotRaySurface,lotActorHeight,lotSurfaceAt,outdoorCellAt,OUTDOOR_GRID_WIDTH} from './lot-surface.js';
import {previewOutdoorPaint,commitOutdoorPreview,
  previewOutdoorFeatureEdit,commitOutdoorFeatureEdit,flowerBatchQuote} from './outdoor-proposals.js';
import {OUTDOOR_PRODUCTS,OUTDOOR_CATALOG,outdoorFeatureRect} from './outdoor-catalog.js';
import {poolBoundaryEdges,poolCellBounds} from './pool-topology.js';
import {protectPoolFromWorldEdit} from './pool-cross-editor.js';
import {canBeginPoolSwim,beginPoolSwim,arrivePoolApproach,
  SWIM_MAX_WAIT_MINUTES} from './pool-swim-runtime.js';
import {poolSwimVisualFrame} from './pool-swim-visual.js';
import {POOL_ACTIVITIES} from './pool-activities.js';
import {poolHouseholdActors} from './pool-navigation.js';
import {poolActionStatus,poolActivityLabel,poolWishCommand} from './pool-touch-policy.js';
import {POOL_FIXTURE_PRICES,poolHasExit} from './pool-equipment.js';
import {previewPoolTiles,previewPoolFixture,previewRotatedPoolFixture,previewPoolHistory,
  poolEditorSnapshot,commitPoolPreviewPersisted} from './pool-editor.js';
import {createPoolVisual,poolFixtureVisualPose} from './pool-visual.js';
import {outdoorBench,outdoorBenchApproach,outdoorBenchPose,outdoorBenchSurface,
  outdoorBenchAvailable,outdoorLightFactor,OUTDOOR_LIGHT_LIMIT} from './outdoor-interactions.js';
import {GRILL_RECIPES,grillRecipe,grillApproach,grillAvailable,
  canGrillRecipe,chooseOutdoorDining,outdoorGrill} from './grill-r1.js';
import {isGardenItem,gardenView,gardenApproach,gardenActionAllowed,
  gardenRequestStillValid} from './gardening.js';
import {playerMayClaimGarden} from './garden-autonomy.js';
import {gardenWishCommand} from './garden-psychology.js';
import {gardenActionSheet} from './garden-presentation.js';
import {OUTDOOR_PALETTE,describeOutdoorSelection} from './outdoor-ux04.js';
import {BUILD_TOOL_GROUPS,buildGroupForTool,describeBuildPreview} from './build-tool-palette.js';
import {createConstructionEditor,proposeConstructionEdit,nearestConstructionEdge,constructionWallOutward,
  starterShellSegments,constructionWallSegments,constructionOpeningEdgeIds,starterShellOffset,BUILD_LOT,BUILD_FINISHES,BUILD_OPENING_STYLES,
  BUILD_DEFAULT_OPENING_STYLE,constructionOpeningStyle,constructionBounds,
  constructionExteriorSegments,constructionPorches,constructionRoomSelection,
  BUILD_WALL_HEIGHTS,BUILD_FACADE_FINISHES,BUILD_PORCH_FINISHES} from './construction.js';
import {ROOF_STYLES,ROOF_MATERIALS,ROOF_PITCHES,ROOF_EAVES,
  roofContains,roofMeshGeometry} from './roof-construction.js';
import {FURNITURE_CATALOG,ORIGINAL_FURNITURE,LEGACY_FURNITURE_IDS,
  instanceRect,furnitureRenderOrigin,rotateLocal} from './furniture-catalog.js';
import {proposeFurnitureMove,projectFurniturePose} from './furniture-layout.js';
import {furnitureSupportModel,supportAncestors,placeableObstacle,validateSupportHeight} from './furniture-attachments.js';
import {placeableFor} from './furniture-placeables.js';
import {supportSurfacesFor} from './furniture-support-surfaces.js';
import {supportPlacementAtRay,turnSupportPlacement,surfacePlacementCandidates} from './furniture-support-picking.js';
import {isWindowPanel,quoteWindowMount,windowMountPose,validateWindowMounts,windowMountVisible} from './window-mount.js';
import {F1_MOVEABLE_PREFABS,createFurnitureEditor,canMoveFurniture,
  snapFurnitureCoordinate,furnitureFloorPoint} from './furniture-editor.js';
import {FURNITURE_HOLD_MS,createFurnitureHoldGesture} from './furniture-hold.js';
import {SHOP_ITEMS,MARKET_OFFERS,findMarketPlacement,findStoredPlacement,buyMarketItem,storeMarketItem,restoreMarketItem,sellMarketItem,canTradeMarketInstance} from './furniture-shop.js';
import {recordFinanceChange} from './finance-ledger.js';
import {HOBBY_ACTIVITIES,HOBBY_SKILLS,HOBBY_CONTENT,READING_ACTIVITY_ID,READING_CONTENT_ID,READING_BOOKS,READING_SKILL_ID,MUSIC_ACTIVITY_ID,MUSIC_DANCE_ACTIVITY_ID,MUSIC_CONTENT_IDS,canReadHobbyContent} from './hobby-reading.js';
import {skillProfileRows} from './skill-presentation.js';
import {musicMovementFrame} from './music-movement.js';
import {createA5CarePresentation} from './a5-care-presentation.mjs';
import {mealArms,cookedTransfer,kitchenMotionFrame,attachCopperPot,syncCopperPot,hasFittedCookware,nativeStandingKitchenPrefab} from './a5-kitchen-motion.mjs';
import {washProfileForSku,settledWashDisplayPose} from './wash-workspace.mjs';
import {hasFittedPrep,attachPrepBoard,syncPrepBoard,PREP_BOARD,prepBoardReceipt} from './prep-board-visual.mjs';
import {attachPrepBowl,syncPrepBowl,prepBowlReceipt} from './prep-bowl-visual.mjs';
import {attachPrepIngredients,syncPrepIngredients,prepIngredientsReceipt} from './prep-ingredients-visual.mjs';
import {A5_MOTION_CLIPS,a5WorldMotion,createA5DryTravel,standingSocialYaw} from './a5-world-motion-policy.mjs';
import {createPaintSurface} from './painted-canvas.js';
import {PAINT_ACTIVITY_ID,PAINT_CONTENT_IDS,PAINT_SUBJECTS,PAINT_SKILL_ID,PAINT_COMPOSITION_SHAPES,canPaintContent,
  paintingSeedFromSession} from './painting.js';
import {COOKING_SKILL_ID,kitchenRecipe,KITCHEN_RECIPES,KITCHEN_QUALITIES,cookingQuality,canCookRecipe,kitchenSummary,
  preparedKitchenMeals,hasKitchenServing,chooseKitchenPlan} from './kitchen.js';
import {KITCHEN_RESTOCK_LABELS,quoteKitchenRestock,quoteCookingRecipe} from './kitchen-market.js';
import {READY_MEAL_IDS,readyMeal} from './ready-meal-catalog.js';
import {quoteReadyMeal} from './ready-food.js';
import {captureEconomyIntent,commitV1EconomyIntent} from './city/economy-owner.js';
import {captureNativeEffectOwner} from './city/native-effect-owner.js';
import {dirtyDishVisualPlan,DISH_VISUAL_CAP} from './dirty-dishes-visual.js';
import {easelPaintingPose,studioArtworkPose} from './painting-visual.js';
import {PAINT_WALL_SLOTS,availablePaintingWallSlots,artworkDisplayPose,
  paintingResaleCredits,transactPainting} from './painting-gallery.js';
import {ART_MARKET_PILOT,artAdmissionQuote,quoteArtSale,projectArtSale} from './art-market.js';
import {readingStage,readingIsSeated,readingHasBook,readingRouteId,arriveReadingJourney} from './reading-journey.js';
import {getActivityDefinition} from './activity-registry.js';
import {getSkillDefinition} from './skill-registry.js';
import {currentSkillLevel} from './skills-engine.js';
import {createMusicAudio,audibleMusicStyle} from './music-audio.js';
import {chooseMusicListeningSpot,validMusicListeningSpot} from './music-listening.js';
import {selectShopCatalog,shopCategoryOptions} from './shop-catalog-selector.js';
import {describeObjectQualities,shopQualitySummary} from './object-quality-presentation.js';
import {compareShopVariants,formatShopVariantComparison,chooseComparableVariant} from './object-quality-comparison.js';
import {legacyObjectRegistry} from './object-legacy-adapter.js';
import {cameraPlacementPose,dragShopPlacement} from './furniture-placement-preview.js';
import {quoteOwnedPlacement,findOwnedPlacement} from './furniture-owned-preview.js';
import {furnitureProduct,FURNITURE_APPEARANCES,FURNITURE_SHOP_TYPES,
  PROCEDURAL_NEW_PREFABS,PROCEDURAL_DEFAULT_SKU} from './furniture-products.js';
import {proceduralFurnitureModel} from './furniture-procedural-library.js';
import {createMeshyFurnitureVisual,markFurnitureOverlay,CAS_FOLDED_BEDDING} from './meshy-furniture-visual.js';
import {meshyStarterFurnitureSku,meshyFurnitureDisplaySku,meshyFurnitureThumbnailUrl,meshyFurnitureSpec} from './meshy-furniture-policy.js';
import {storageInspectionState} from './storage-contact.mjs';
import {createStorageReachPreview} from './storage-reach-preview.mjs';
import {ofInteriorDiningPlateY,ofInteriorOverlay} from './of-interior-assets.js';
import {createOutdoorVegetationVisual} from './of-vegetation-visual.js?v=pf-12';
import {createGardenVisual} from './of-garden-visual.js';
import {createOutdoorFurnitureVisual} from './of-outdoor-visual.js';
import {furnitureThumbnailFaces} from './furniture-thumbnails.js';
import {furniturePoint,furniturePose,inverseFurniturePose,furnitureBounds,
  fixtureContactLayout,furnitureInstance,furnitureLabelTargets} from './furniture-transform.js?v=ux3-06';
import {resolveActionFurniture,furnitureActionApproach} from './furniture-catalog.js';
import { SOCIAL_ACTIONS, relationshipLabel, canStartSocial, startSocial,
  arriveSocial, cancelSocial, autonomousSocialChoice, startConversation,
  chooseSocialLine,nextSocialLine,finishSocialConversation,startSharedSocial,startBranchSocial } from './relationships.js';
import {availableSocialActions,relationSummary,BRANCH_ACTIONS,getPair,episodeContext,socialKnowledgeNotes,socialCommunicationNotes} from './social-graph.js';
import {latestEpisodes} from './social-episodes.js';
import {relationshipPanelModel} from './relationship-context.js';
import {pairDynamic} from './social-dynamics.js';
import {romanceStatus,romanceLoveDescription,romanceClimate,romanceAvailability,
  setRomancePreference,romancePreferenceSummary} from './romance.js';
import {enqueueAction,pendingActions,removeQueuedAction,dispatchActionQueues,MAX_ACTION_QUEUE,
  blockedActions,parkQueuedHead,parkInterruptedAction,prepareQueueEdit,queueMutationRevision,createQueueEditGate,
  MAX_BLOCKED_QUEUE} from './action-queue.js';
import {newSocialWalkGuard,inspectSocialWalk,recoverableSocialCommand} from './queue-rescue.js';
import {newQueuedHeadGuard,inspectQueuedHead} from './qsk-07-fairness.js';
import {newWalkGuard,resetWalkGuard,walkingRetryAllowed} from './qsk-07-fairness.js';
import {isLegacyCareWalk,legacyCareArrivalClear,recoverLegacyCareWalk} from './legacy-care-walk.js';
import {labelQueuedTask,labelActiveTask} from './qsk-11-task-labels.js';
import {visibleActionPhase,queuedActionStatus,blockedActionMessage,
  interruptionQuestion,verifiedLastEvent} from './qsk-08-touch-ux.js';
import {planButtonLabel,queueViewerResident,commandReceipt,offerForName} from './ux01-plan-ui.js';
import {createLegacyLocalOwnerTopology,createLiveOwnerReader} from './city/live-owner-read.js';
import {qualifyNativePopulationIntent} from './city/owner-read.js';
import {localNativeLot,captureNativeLotEdit,matchesNativeLotEdit} from './city/native-lot.js';
import {captureLocalCommandOwner,qualifyLocalInteraction,localSpecialStopKind,commitV1LocalSpecialStop,applyLocalAutonomy} from './city/command-owner.js';
import {createHouseholdSpeedController} from './sleep-acceleration.js?v=pf-15';
import {GIFT_CATALOG,LEISURE_CATALOG,inventoryFor,sharedDuration} from './gifts-leisure.js';
import {CONVERSATION_TOPICS,conversationOptions,conversationTranscript,
  conversationTopicChoices,switchConversationTopic,conversationClosureReason,activeConversationAction} from './conversation-engine.js';
import { WISHES, MEMORY_TEXT, refreshMind } from './psychology.js';
import {getPerspective,latestSentiments} from './social-perspective.js';
import {visibleEmotions} from './emotion-engine.js';
import {consumeSocialReactions,clearSocialReactions} from './social-feedback.js';
import {createReactionBadges} from './reaction-badges.js';
import {needPresentation,moodPresentation,moodTone,moodHeadOrbitPoint} from './mood-presentation.js';
import {moodActionPolicy} from './mood-action-policy.js';
import {traitLabels,interestLabels} from './trait-catalog.js';
import { createCharacterRig,applyShowerAppearance } from './characters.js';
import {createMeshyVisual} from './meshy-visual.js?v=1.2t';
import {createSeatSurface,seatSlot} from './interaction-anchors.js';
import {purchasedSeatPrefab,purchasedSeatPose,purchasedSeatSurface,
  purchasedDiningSeatPose,purchasedDiningSeatSurface} from './seat-furniture.js';
import {diningSeatApproach,diningPlatePosition,diningChairPullLimit,
  diningChairPullOffset} from './dining.js';
import {UTILITY_FURNITURE,UTILITY_ACTION_IDS,furnitureUseWeight,lampIsOn} from './furniture-interactions.js';
import {MOUNTED_LIGHTS,lightingMountPose,mountedAnchorAt,mountedLightIsOn,setMountedLightMode,
  mountedFixturesSurviveEdit,prioritizeVisibleLights} from './mounted-lighting.js';
import {createMiraMeshyVisual} from './meshy-mira-visual.js?v=1.2t';
import {physicalSocialView,physicalPairFrame} from './a5-physical-social.mjs';
import {hugMotion,hugPairTarget} from './romantic-hug.js';
import {kissMotion,kissPairTarget} from './romantic-kiss.js';
import {intimacyFrame,intimacyBedPlan} from './romantic-intimacy.js';
import {romanticEveningVignette} from './romantic-evening-scene.js';
import {planRomanticEveningTable} from './romantic-evening-stage.js';
import {planRomanticEveningSofa,romanticEveningSofaFrame,
  romanticSofaSlotOffset} from './romantic-sofa-stage.js';
import {meshVisualPreference,MESHY_VISUAL_KEY,meshSeatRuntimeSettings} from './meshy-visual-policy.js';
import { createAnimationState,stepAnimation,applyCharacterAnimation } from './animations.js';
import {WALK_PHASE_PER_METER,advanceVisualGait,createLegacyDryWalk} from './locomotion.js';
import {SOFA_LAYOUT,SOFA_POSE,SOFA_APPROACH} from './pose-config.js';
import {createSofaTransition,advanceSofaTransition,sofaTransitionPose} from './sofa-transition.js';
import {BED_SLOTS,BED_LAYOUT} from './bed-layout.js';
import {TV_WATCH_POSE,tvScreenFrame} from './tv-interaction.js';
import {sportsTvFrame,paintSportsTv,sportsWatchOpportunity} from './sports-tv.js';
import {sportsAutoIntent,recordSportsAutoStart} from './sports-autonomy.js';
import {chooseTvSofa,tvSofaView,restoredTvSeat} from './tv-seating.js?v=tv-recovery1';
import {planSharedTv,liveSharedTv,liveAddressedTv,restoredSharedTvSeat,sharedTvStandingPose} from './tv-together.js';
import {planPairedHobby,livePairedHobby,liveAddressedPairedHobby} from './paired-hobby.js';
import {createBedTransition,advanceBedTransition,bedTransitionPose,bedBeddingPose} from './bed-transition.js';
import {FRIDGE_LAYOUT,FRIDGE_FACING_YAW,fridgeActionFrame,carriedFridgePortion,closeFridgeDoor,mealRouteMetersPerSecond} from './fridge-interaction.js';
import {SHOWER_LAYOUT,createShowerTransition,advanceShowerTransition} from './shower-interaction.js';
import {TOILET_LAYOUT,createToiletTransition,advanceToiletTransition} from './toilet-interaction.js';
import {createPrivacyMosaicMaterial} from './privacy-mosaic.js';
import {proposeFurnishedRoomMove,createHouseholdConstructionEditor} from './furnished-room.js';
import {residentSegmentClear,residentIdsForSimulation,cancelAdditionalResidentAction,setIndependentHouseholdControls,ordinaryPersonalStopKind,createOrdinaryStopGate,commitV1OrdinaryPersonalStop,createPlayerPoolStopIntent,commitV1PlayerPoolStop} from './resident-activity-runtime.js';
import {residentRoster,residentDisplayName,effectiveHudSelection,residentScenePose,residentSceneOccupants,CAS_ACTIONS,syncResidentPickerWorkStatus,residentRenderPoint} from './resident-hud.js';
import {createNeighborhoodTopology} from './city/neighborhood-content.js';
import {createNeighborhoodScene,neighborhoodSceneKey} from './city/neighborhood-scene.js';
import {createNeighborhoodMapUI} from './city/neighborhood-map.js';
import {spatialContext,residentAtHome,residentEnvironment} from './city/spatial-context.js';
import {requireDurableTravelHandoffs,prepareNativeTravelHandoff} from './city/spatial-runtime.js';
import {cityToLocal} from './city/catalog.js';
import {earlierReadyInvitation,addressedSocialPeers,addressedBranchChoices,queueAddressedSocial,queueAddressedShared,queueAddressedConversation,finishAddressedConversation,cancelAddressedSocial} from './resident-social-runtime.js';
import { HOUSEHOLD_IDS, RESIDENT_NAMES, newHousehold, loadHousehold, getActor, getActorName,
  selectResident, furnitureAvailable, chooseResidentAction, setHouseholdAutonomy, advanceHouseholdRuntime,
  residentAutonomousChoice,residentMealSequence,tryResidentOptionalActivity,preferredSoloHobbyBeforeTalk,recordResidentGardenStart,
  recordResidentPoolStart,
  bedDestinationFor,preemptAutomaticForManual,
  nearestAvailableDiningTable, enableArtMarketPilot, reconcileArtMarket } from './household.js';

// A fully code-authored room: no PlayCanvas Editor or 3D asset pipeline required.
const $ = id => document.getElementById(id);
const canvas = $('game-canvas');
// R9.1 portrait presentation; an explicit legacy fallback keeps the old UI available.
const r91Candidate=new URLSearchParams(location.search).get('ux3')!=='legacy';
let r91Hud=null;
// Prevent Safari native selection/callouts on game UI without swallowing taps,
// camera pointer events, scrollable panels or editable field gestures.
installMobileGesturePolicy(document.querySelector('.app-shell'),canvas);
const intimacyVeil=$('intimacy-veil');
const loadingProgress=createLoadingProgress([
  {id:'cache',label:'Подключаем кэш 3D-моделей',optional:true},
  {id:'engine',label:'Запускаем PlayCanvas',optional:false},
  {id:'scene',label:'Строим дом и участок',optional:false},
  {id:'interface',label:'Подключаем управление',optional:false},
  {id:'frame',label:'Ожидаем первый кадр WebGL',optional:false},
  {id:'alex',label:'Загружаем модель Алекса',optional:true},
  {id:'mira',label:'Загружаем модель Миры',optional:true}
],({completed,total},stages)=>{
  $('loading-count').textContent=completed+' / '+total;
  $('loading-bar').style.width=(completed/total*100)+'%';
  const pending=stages.find(stage=>stage.status==='pending');
  $('loading-status').textContent=pending?'Сейчас: '+pending.label:
    'Игровой мир готов. Дополнительная мебель может догружаться во время игры.';
  $('loading-stages').replaceChildren(...stages.map(({id,label,status})=>{
    const li=document.createElement('li');li.dataset.stage=id;li.dataset.status=status;
    const mark=document.createElement('span');mark.className='loading-stage-mark';
    mark.setAttribute('aria-hidden','true');
    mark.textContent=status==='pending'?'○':status==='ready'?'✓':'!';
    const detail=document.createElement('span');
    detail.textContent=label+(status==='fallback'
      ? (id==='cache'?' · обычная сеть':' · резервный облик')
      : status==='ready'?' · готово':' · ожидаем');
    li.append(mark,detail);
    return li;
  }));
});
// Only propose the phone's LOCAL date at first creation/migration. Saved anchors win forever.
function suggestedGameDate(){
  try{
    const d=new Date();
    return toISODate({year:d.getFullYear(),month:d.getMonth()+1,day:d.getDate()});
  }catch{return DEFAULT_CIVIL_DATE;}
}
const calendarSuggestion=suggestedGameDate();
let legacyOwnerTopology=createLegacyLocalOwnerTopology();
const world03QA=new URLSearchParams(location.search).get('world03')==='qa'&&new URLSearchParams(location.search).get('furniture')==='qa';
const neighborhoodTopology=createNeighborhoodTopology();
// Recovery can still report inaccessible storage without inventing an empty save.
const saveStorage=(()=>{try{return localStorage;}catch{return Object.freeze({getItem(){throw new Error('storage-unavailable');},setItem(){throw new Error('storage-unavailable');}});}})();
let game;
let world03MapPause=false,world03VisualFault=false,openWorld03Map=()=>false;
let executeWorld03Travel=()=>({ok:false,reason:'travel-unavailable'});
let portablePreviewPaused=false,pendingCityMigration=null,cityNewGameSeed=null,cityRecoveryWitness=null;
let beforeCityRecoveryRestore=()=>{},runtimeInitialised=false;
const householdSpeed=createHouseholdSpeedController();
let calendarNeedsPersistence=false;
let billsNeedsPersistence=false;
// If loading any existing save fails (including future/invalid population),
// never let the fallback session overwrite the original on-device bytes.
let saveStorageLocked=false;
// Document-local fence after a V1 write whose durable outcome is unknown.
let v1WriteUncertain=false,boundWriteUncertain=false;
// Production registry activation is a one-way durable selection of a
// separate bound checkpoint. A missing key stays in the compatible v1
// runtime until the player opens Characters and native preflight succeeds.
const mobDiagnostic=new URLSearchParams(location.search).get('mob')==='qa';
const registryReleaseKey=SAVE_KEY+'.population-v1';
const legacyDiagnostic=new URLSearchParams(location.search).get('furniture')==='qa';
// Normal entry upgrades the selected city1 owner after native preflight.
// Keep the isolated furniture/legacy and MOB diagnostic controls intact.
const world03Activation=!mobDiagnostic&&(world03QA||!legacyDiagnostic);
// Both production formats share the original production registry lock.
// The native root must not be read/adopted before the exclusive grant.
let releaseSaveLease=null,saveLeaseRetired=false;
let cityLeaseAdmission;
try{cityLeaseAdmission=await acquireSaveLease(navigator.locks,registryReleaseKey);}
catch{cityLeaseAdmission={status:'unavailable'};}
const saveLeaseAdmission=cityLeaseAdmission.status;
let citySaveLease=cityLeaseAdmission.lease??null;
let saveWriteLease=saveLeaseAdmission==='held';
if(saveWriteLease)releaseSaveLease=()=>releaseCitySaveLease(citySaveLease);
async function requestRecoveryLease(){
 if(saveLeaseHeld(citySaveLease))return {status:'held',lease:citySaveLease};
 let result;try{result=await acquireSaveLease(navigator.locks,registryReleaseKey);}catch{return {status:'unavailable'};}
 if(result.status==='held'){
  citySaveLease=result.lease;saveWriteLease=true;saveLeaseRetired=false;
  releaseSaveLease=()=>releaseCitySaveLease(citySaveLease);
 }
 return result;
}
// Startup recovery has no normal game lifecycle handlers yet.
window.addEventListener('pagehide',event=>{
 if(event.isTrusted&&!runtimeInitialised){saveWriteLease=false;releaseCitySaveLease(citySaveLease);}
});
let mobR4QA=mobDiagnostic;
if(saveWriteLease&&!mobDiagnostic){try{mobR4QA=saveStorage.getItem(registryReleaseKey)!==null;}catch{saveStorageLocked=true;}}
const mobR4Key=mobDiagnostic?SAVE_KEY+'.mob-r4-qa':registryReleaseKey;
// Never interpret a selected city2 envelope using the old one-lot catalog.
// Already selected city2 is never downgraded by diagnostic query flags.
if(saveWriteLease&&mobR4QA&&!mobDiagnostic){
 try{
  const header=JSON.parse(saveStorage.getItem(mobR4Key));
  if(header?.kind==='lifesim-city-save'&&header.schema===2){
   if(!neighborhoodTopology.ok)saveStorageLocked=true;
   else legacyOwnerTopology=neighborhoodTopology;
  }
 }catch{/* The strict session reports malformed bytes. */}
}
const recoveryTopology=world03Activation&&neighborhoodTopology.ok?neighborhoodTopology:legacyOwnerTopology;
let independentStorageSession=null,mobStartupError=null;
const saveRecoveryUI=createSaveRecoveryUI({
 document,storage:saveStorage,sourceKey:SAVE_KEY,key:mobR4Key,allowRestore:!mobDiagnostic,
 catalog:recoveryTopology.catalog,mapping:recoveryTopology.mapping,spatial:recoveryTopology.spatial,legacyCatalog:recoveryTopology.legacyCatalog,
 getLease:()=>citySaveLease,requestLease:requestRecoveryLease,
 getWitness:()=>cityRecoveryWitness??independentStorageSession?.recoveryWitness,
 getUncertaintyNotice:()=>v1WriteUncertain||boundWriteUncertain?$('save-uncertainty'):null,
 onOpen:()=>{portablePreviewPaused=true;},
 onClose:()=>{portablePreviewPaused=false;},
 beforeRestore:()=>{beforeCityRecoveryRestore();},
 onRestored:()=>{saveWriteLease=false;releaseCitySaveLease(citySaveLease);window.location.reload();}
});
try {
  if(!saveWriteLease)throw new Error('save-lease-'+saveLeaseAdmission);
  if(saveStorageLocked)throw new Error('storage-unreadable');
  if(mobR4QA){
    const opened=openIndependentStorageSession(saveStorage,SAVE_KEY,mobR4Key,{allowPortableBackup:!mobDiagnostic,...(!mobDiagnostic?{lease:citySaveLease,catalog:legacyOwnerTopology.catalog,mapping:legacyOwnerTopology.mapping,spatial:legacyOwnerTopology.spatial,legacyCatalog:legacyOwnerTopology.legacyCatalog}:{})});
    if(opened.status!=='ready'){mobStartupError=opened.reason;throw new Error(opened.reason);}
    independentStorageSession=opened;game=opened.root;
  }else{
  const storedSnapshot=readV1Save(saveStorage,SAVE_KEY);
  if(storedSnapshot.status==='locked')
    throw new Error('Unsupported or damaged saved game');
  const stored=storedSnapshot.value;
  billsNeedsPersistence=stored?.householdBills?.schema!==1;
  calendarNeedsPersistence=stored?.calendar?.schema!==1||
    !parseCivilDate(stored.calendar.startCivilDate);
  if(storedSnapshot.status==='missing'&&!mobDiagnostic){
   const fresh=createCityNewGameSeed(calendarSuggestion);game=fresh.root;cityNewGameSeed=fresh.seed;
  }else game=loadHousehold(stored,calendarSuggestion);
  }
  if(!mobDiagnostic&&independentStorageSession?.format!=='city'&&legacyOwnerTopology.ok){
   const captured=captureCityMigration(saveStorage,{
    sourceKey:SAVE_KEY,key:registryReleaseKey,lease:citySaveLease,
    catalog:legacyOwnerTopology.catalog,mapping:legacyOwnerTopology.mapping,
    expectedRuntimeRoot:game,newGameSeed:cityNewGameSeed
   });
   if(captured.ok){
    const prepared=prepareCityMigration(captured.capture);
    if(prepared.ok)pendingCityMigration=prepared.proposal;
    else if(prepared.recoveryRequired)throw new Error(prepared.reason);
   }else if(captured.recoveryRequired)throw new Error(captured.reason);
  }
} catch (error) {
  mobStartupError=mobStartupError||error?.message||'storage-failed';
  saveStorageLocked=true;
}
// Never initialize a substitute world for a failed authority read.
if(saveStorageLocked){
 saveRecoveryUI.mount($('loading'),{
  reason:mobStartupError||'storage-unreadable',
  message:saveLeaseAdmission==='busy'?'Игра открыта в другой вкладке. Закройте её и повторите загрузку. Скачать данные можно и сейчас.':
   saveLeaseAdmission==='unavailable'?'Браузер не предоставил безопасную запись. Откройте игру в Safari. Доступные данные можно скачать для восстановления.':undefined
 });
}else{
runtimeInitialised=true;
// OF-C deterministic browser evidence: the normal v1 loader resumes time.
 // Only an explicit QA URL starts paused; production save semantics are unchanged.
 if(new URLSearchParams(location.search).get('furniture')==='qa'&&
    new URLSearchParams(location.search).get('garden-start-paused')==='1'){
   if(isIndependentIntegratedHousehold(game))setIndependentHouseholdControls(game,{paused:true});
   else{game.paused=true;game.otherSim.paused=true;}
 }
const musicAudio=createMusicAudio();
let savedBiographyKeys=new Set(biographyFactKeys(game));
let musicMutedByPlayer=false; // explicit silence wins over future Listen taps
const audioButton=$('music-audio-toggle');
function refreshMusicAudioButton(){
  const state=musicAudio.status();
  const audible=state.enabled&&!state.muted&&state.running;
  audioButton.textContent=audible?'🔊 Выключить звук':'🔇 Включить звук';
  audioButton.setAttribute('aria-pressed',String(audible));
  audioButton.title=state.enabled&&!state.running
    ?'Safari приостановил звук — коснитесь для возобновления'
    :'Звук звучит только во время прослушивания';
}
audioButton.addEventListener('click',async()=>{
  const state=musicAudio.status();
  if(state.enabled&&!state.muted&&state.running){
    musicMutedByPlayer=true;musicAudio.setMuted(true);
  }else{
    musicMutedByPlayer=false;await musicAudio.enable();
  }
  refreshMusicAudioButton();
});
refreshMusicAudioButton();
const needTrendTracker=createNeedTrendTracker();
// The old actor selection remains unchanged for two-rig animation/gameplay.
// Extra selection is a view/explicit-ID queue, never an alias for Alex/Mira.
let hudResidentId=game.selectedSim;
let casDetailsOpenId=null;
const activeHudResident=()=>effectiveHudSelection(game,hudResidentId);
const hudName=()=>residentDisplayName(game,activeHudResident());
const selectedActor = () => getActor(game,game.selectedSim);
const contextActor=()=>getActor(game,activeHudResident());
const independentRuntime=()=>isIndependentIntegratedHousehold(game);
const sceneActor=id=>activeResidentActor(game,id);
const refreshLocalMoods=()=>{for(const [id,actor] of activeResidentEntries(game))refreshMind(actor,residentEnvironment(game,id));};
const selectedName = () => residentDisplayName(game,game.selectedSim)||getActorName(game.selectedSim);
const visualQuery = new URLSearchParams(window.location.search).get('model') || '';
// The photographed 0.7c contact solver moved Alex outside the couch by
// treating a game-owned animated X/Z root as an independent world root.
// Default is guarded vertical-only contact. Full XYZ+IK is explicitly opt-in,
// not shipped as a user-facing default until it passes real-device QA.
const seatQuery = new URLSearchParams(window.location.search);
const seatSettings=meshSeatRuntimeSettings(
  seatQuery.get('seat'),seatQuery.get('ik'),seatQuery.get('legs'));
const seatMode=seatSettings.mode;
const seatContactEnabled=seatSettings.enabled;
const seatIKEnabled=seatSettings.footIK;
const seatFootPlantEnabled=seatSettings.footPlant;
let meshyPreferred = meshVisualPreference(null,visualQuery);
try { meshyPreferred=meshVisualPreference(localStorage.getItem(MESHY_VISUAL_KEY),visualQuery); }
catch { /* Safari private mode may reject storage; use the in-memory choice. */ }
function updateMeshModelButton(){
  const button=$('mesh-model-btn');
  button.setAttribute('aria-pressed',String(meshyPreferred));
  button.setAttribute('aria-label',meshyPreferred
    ? 'Алекс и Мира: 3D-модели Meshy. Нажмите, чтобы вернуть старые модели.'
    : 'Алекс и Мира: старые модели. Нажмите, чтобы включить 3D-модели Meshy.');
  $('mesh-model-state').textContent=meshyPreferred?'MESHY':'СТАРЫЙ';
}
$('mesh-model-btn').addEventListener('click',()=>{
  meshyPreferred=!meshyPreferred;
  try{localStorage.setItem(MESHY_VISUAL_KEY,meshyPreferred?'meshy':'legacy');}
  catch{/* This is only a visual preference and never blocks gameplay. */}
  updateMeshModelButton();
  toast(meshyPreferred?'3D-облики Алекса и Миры включены':'Оба жителя: прежние облики');
});
updateMeshModelButton();

// Optional first-use explanation does not pause, enqueue or persist gameplay.
// Only an independent localStorage *UI preference* tracks whether it was read.
const {openTour,closeTour}=createTourUI({
  element:$,document,requiredDialogue:()=>dialogueNeedsDecision(game),
  rememberDismissal:()=>{
    try{localStorage.setItem(UI_TOUR_STORAGE_KEY,'done');}
    catch{/* Safari private browsing: play without persistent UI hints. */}
  },
  onReplay:()=>{
    setViewOpen(false);
    closeInsightPanel();closeMindPanel();closeSocialContext();select(null);
    queueVisible=false;renderQueuePanel(true);
  }
});

// Comfort C2: UI-only house tool picker. All editor mutations stay in
// the existing, tested Build/Furnish handlers.
const homeMenu=createHomeMenu({
  element:$,document,requestFrame:requestAnimationFrame,
  canOpen:()=>!(dialogueNeedsDecision(game)||furnishMode||buildMode||outdoorMode),
  requiredDialogue:()=>dialogueNeedsDecision(game),
  onOpen:()=>{
    setViewOpen(false);
    calendarUI.close();closeCalendarAnchorPanel();
    closeTour();closeInsightPanel();closeMindPanel();closeSocialContext();select(null);
    queueVisible=false;renderQueuePanel(true);
  }
});
const setHomeOpen=homeMenu.setOpen;
$('menu-rotate-btn').addEventListener('click',()=>$('rotate-camera-btn').click());
$('menu-reset-camera-btn').addEventListener('click',()=>$('reset-camera-btn').click());
const syncCameraMenu=()=>{
  const rotating=$('rotate-camera-btn').getAttribute('aria-pressed')==='true';
  $('menu-rotate-btn').setAttribute('aria-pressed',String(rotating));
  $('menu-rotate-btn').textContent=rotating?'⟳ Камера: вращение одним пальцем':'⟳ Камера: перемещение одним пальцем';
};
new MutationObserver(syncCameraMenu).observe($('rotate-camera-btn'),{
  attributes:true,attributeFilter:['aria-pressed']
});
syncCameraMenu();

// View remains a presentation-only popover: all commands and mode guards
// stay in game, while the DOM/pointer/focus wiring belongs to the adapter.
const viewPopover=createViewPopover({
  element:$,canvas,document,window,requestFrame:requestAnimationFrame,
  canOpen:()=>!(dialogueNeedsDecision(game)||furnishMode||buildMode||outdoorMode),
  requiredDialogue:()=>dialogueNeedsDecision(game),
  onOpen:()=>{
    setHomeOpen(false);calendarUI.close();closeCalendarAnchorPanel();
    closeTour();closeMindPanel();closeInsightPanel();queueVisible=false;renderQueuePanel(true);
    closeSocialContext();
    select(null);
  }
});
const setViewOpen=viewPopover.setOpen;
const META = {
  bed: { title: 'Уютная кровать', category: 'Спальня', description: 'Сон восстанавливает энергию', icon: '☾', anchor: [-2.5, 1.22, -1.48] },
  fridge: { title: 'Холодильник', category: 'Кухня', description: 'Быстрый перекус утоляет голод немного. Полноценный обед — за ближайшим подходящим столом', icon: '◕', anchor: [3.42, 2.13, -2.79] },
  shower: { title: 'Душевая', category: 'Ванная', description: 'Душ повышает уровень гигиены', icon: '✧', anchor: [-3.65, 2.16, 2.45] },
  toilet: { title: 'Унитаз', category: 'Ванная', description: 'Приватное использование туалета восстановит потребность', icon: 'WC', anchor: [-1.65, 1.28, 3.14] },
  sofa: { title: 'Диван', category: 'Гостиная', description: 'Отдых повышает уровень досуга', icon: '♫', anchor: [1.35, 1.38, 1.54] },
  seat: { title: 'Кресло или стул', category: 'Сиденья', description: 'Посидеть на выбранном предмете · без бонуса навыков', icon: '▣', anchor: [0,1.2,0] },
  dining: {title:'Обеденный стол',category:'Столовая',description:'Нужны холодильник и свободный стул лицом к столу. Житель возьмёт еду, сядет и поест.',icon:'🍽',anchor:[0,.85,0]},
  cook: {title:'Плита',category:'Кухня',description:'Холодильник → рабочая поверхность → плита. Готовые порции хранятся для обеда за столом.',icon:'🍳',anchor:[0,1.15,0]},
  prep: {title:'Рабочая поверхность',category:'Кухня',description:'Подготовка ингредиентов происходит здесь во время готовки.',icon:'▤',anchor:[0,1.05,0]},
  wash: {title:'Кухонная мойка',category:'Кухня',description:'Вымыть накопившуюся после обедов посуду.',icon:'◉',anchor:[0,1.12,0]},
  lamp: { title:'Торшер',category:'Освещение',description:'Переключить настоящий свет после подхода к выбранному торшеру',icon:'☀',anchor:[0,1.3,0] },
  mirror: { title:'Зеркало',category:'Уход за собой',description:'Причёсывание: 17 мин, без прироста навыка. Репетиция речи: 24 мин, +18 XP харизмы после завершения; немного общения и досуга.',icon:'◇',anchor:[0,1.4,0] },
  dresser: { title:'Комод',category:'Хранение',description:'Подойти и открыть ящики или дверцы комода',icon:'▤',anchor:[0,.75,0] },
  wardrobe: { title:'Гардероб',category:'Хранение',description:'Подойти к шкафу и осмотреть одежду и полки',icon:'▥',anchor:[0,1.6,0] },
  tv: { title: 'Телевизор', category: 'Гостиная', description: 'Сядет на свободный диван с видом на экран или посмотрит стоя, если мест нет', icon: '▣', anchor: [3.5, 1.42, .36] },
  hobby: { title: 'Книжный шкаф', category: 'Гостиная',
    description: 'Подойти к шкафу, выбрать историю и почитать. Досуг растёт во время чтения, а навык — от практики.',
    icon: '📖', anchor: [0,1.5,0] },
  paint: {title:'Мольберт',category:'Творчество',description:'Рисовать настоящую картину · выбрать тему и пополнить личную коллекцию.',icon:'🎨',anchor:[0,1.4,0]},
  music: {title:'Музыкальный центр',category:'Гостиная',
    description:'Выбери музыкальный стиль: слушай спокойно или танцуй. Оба занятия сопровождаются движениями и звуком.',
    icon:'♫',anchor:[0,1.1,0]}
};

let focusSelectedCamera=()=>false; // Bound once to the live PlayCanvas camera in boot.
let cancelSelectedCameraFocus=()=>{};
const residentDoubleTap=createResidentDoubleTap();
let updatePhoneProps=()=>{}; // Cosmetic phone mesh is bound when the 3D rigs exist.
let casCreation=null; // QA-only transient CAS screen; never serialized.
let furnishMode=false; // F1 is an independent, unsaved UI mode; manual pause is untouched.
let buildMode=false; // F5-A separate pause-on-editor; house geometry persists, UI mode does not.
let outdoorMode=false; // LOT-B1 transient outdoor editor: world and credits still persist in root-v1.
let selected = null;
let selectedFurnitureInstanceId=null; // action-specific target, never in household save
let beginAction = () => false;
let beginSocial = () => false;
let conversationTopicPicker=false;
let conversationDisplayKey='';
let sharedPicker=false;
let sharedDisplayKey='';
let branchPicker=false;
let branchDisplayKey='';
let socialMenuCategory=null;
let socialContextVisible=false; // UI-only: no changes to the saved simulation.
let socialAnchor=null; // CSS position from tapped world resident, never serialized.
let socialMenuDisplayKey='';
let queueVisible=false;
let queueInspectResident=null;
let queueReceiptTimer=null;
let queueDisplayKey='';
let planPeekKey='';
let insightOpen=false,insightDisplayKey='';
let socialFlashLeft=0;
let dispatchPlannedActions=()=>[];
let debugTapCount=0;
let debugTapAt=0;
let resetRuntime = () => {};
let restartAutonomyWait = () => {};
let onManualCommandQueued = () => {};
let inspectQueueWait=()=>null;
// The legacy toast(message, options) interface is preserved at every call site.
let refreshNotificationPhone=()=>{};
const toast=createToastUI({
  element:$('toast'),document,
  incidentPending:id=>pendingWorkIncident(game,id),
  openIncident:id=>openWorkIncident(id),
  onNotice:(message,{incidentResidentId})=>{
    const incidentId=incidentResidentId?pendingWorkIncident(game,incidentResidentId)?.id:null;
    if(appendNotification(game,message,{incidentResidentId,incidentId}))refreshNotificationPhone();
  }
});
// Never serialize a not-yet-rendered fallback household during a failed 3D boot.
// The last valid on-device save stays byte-for-byte untouched until startup succeeds.
let bootReadyToSave=false;
// Native WebGPU loss permanently retires this document; recovery reads storage.
let graphicsRestartRequired=false;
let casStartupPending=false;
// After confirmed backup import, pagehide/visibility/timer must NEVER write the old live family.
let restoreReloadPending=false;
// READ-P2: observation only, never a new save authority.

const currentNativeLot=()=>localNativeLot(game,legacyOwnerTopology);
const ownerReadQA=new URLSearchParams(location.search).get('world-read')==='qa';
// QA-only matched control: same native game and UI, no adopted owner or projection.
const ownerReadControl=ownerReadQA&&new URLSearchParams(location.search).get('world-read-control')==='1';
let ownerReadRequestCount=0,ownerReadLast=null;
const ownerReader=createLiveOwnerReader(()=>({
 root:game,session:mobR4QA?independentStorageSession:null,
 catalog:legacyOwnerTopology.catalog,mapping:legacyOwnerTopology.mapping,
 ready:!ownerReadControl&&legacyOwnerTopology.ok&&bootReadyToSave&&!saveStorageLocked&&!restoreReloadPending&&saveWriteLease,
 hudId:hudResidentId,queueActorId:queueVisible?queueInspectResident:null
}));
function retireOwnerReadForReload(){restoreReloadPending=true;queueGate.clear();clearStopGates();ownerReader.revoke();}
function markOwnerStorageLocked(){saveStorageLocked=true;queueGate.clear();clearStopGates();ownerReader.revoke();}
function fenceUncertainV1Write(){
 if(v1WriteUncertain)return;
 v1WriteUncertain=true;markOwnerStorageLocked();showSaveUncertainty();
}
function fenceUncertainBoundWrite(){
 if(boundWriteUncertain)return;
 boundWriteUncertain=true;
 if(mobR4QA)lockIndependentStorage();else markOwnerStorageLocked();
 // The backup preview is a native top-layer modal; retire its pending
 // candidate even when uncertainty came from a separate autosave.
 if($('backup-review')?.open)closeBackup();
 showSaveUncertainty();
}
function showSaveUncertainty(){
 // The authoritative warning is not a timed toast and cannot be replaced by one.
 const warning=$('save-uncertainty');warning.hidden=false;
 // A native modal is in the top layer; show the same warning inside CAS if
 // a candidate-first profile write failed while the editor was open.
 const modal=$('cas-create-dialog');
 if(modal?.open){const copy=warning.cloneNode(true);copy.removeAttribute('id');copy.classList.add('save-uncertainty-inline');modal.querySelector('.cas-shell')?.prepend(copy);}
}
function replaceOwnerReadRoot(next){queueGate.clear();clearStopGates();ownerReader.revoke();game=next;ownerReader.adopt();}
function replaceOwnerReadLibrary(next){queueGate.clear();clearStopGates();ownerReader.revoke();game.characterLibrary=next;ownerReader.adopt();}
if(ownerReadQA)window.__LifeSimWorldReadQA=Object.freeze({
 status:()=>({requests:ownerReadRequestCount,last:ownerReadLast,ready:bootReadyToSave,
  locked:saveStorageLocked,lease:saveWriteLease,v1WriteUncertain,boundWriteUncertain,sessionLocked:independentStorageSession?.locked??null,adopted:ownerReader.isAdopted(),control:ownerReadControl,reloading:restoreReloadPending,selected:game.selectedSim,hud:activeHudResident(),
  queue:queueVisible?queueViewerResident(activeHudResident(),queueInspectResident,residentIdsForSimulation(game)):null}),
 read:()=>ownerReader.read(),
 nativeDirectory:()=>{const d=createPopulationDirectory(game);return {people:d.ids.length,kinship:d.kinship.length,references:d.referenceOnlyIds.length};},
 rootBytes:()=>JSON.stringify(game)
});
const canWriteGameSave=()=>bootReadyToSave&&!graphicsRestartRequired&&!saveStorageLocked&&!restoreReloadPending&&saveWriteLease&&!portablePreviewPaused;
// COMMAND uses the same native root, lease and explicit local mapping. The
// inspected queue owner is independent of the currently controlled actor.
const queueGate=createQueueEditGate(()=>{
 const residentId=queueViewerResident(activeHudResident(),queueInspectResident,residentIdsForSimulation(game));
 const actor=activeResidentActor(game,residentId);
 return {root:game,residentId,actor,ready:!!actor&&queueVisible&&canWriteGameSave()&&
  !dialogueNeedsDecision(game)&&legacyOwnerTopology.ok&&
  currentResidenceId(game)===legacyOwnerTopology.mapping.dwellingId&&
  (!mobR4QA||independentStorageSession?.root===game&&!independentStorageSession.locked)};
});
// Two existing presentation surfaces share the same operation, not a new
// independent owner or save writer. Retire each handle set on its own redraw.
function stopContext(surface){
 const residentId=surface==='queue'?queueViewerResident(activeHudResident(),queueInspectResident,residentIdsForSimulation(game)):activeHudResident();
 const actor=activeResidentActor(game,residentId);
 const visible=surface==='queue'?queueVisible:surface==='ground'?!$('ground-walk-menu').hidden:casDetailsOpenId===residentId&&!casDetails.hidden;
 return {root:game,residentId,actor,surface,ready:!!actor&&visible&&canWriteGameSave()&&
  !dialogueNeedsDecision(game)&&legacyOwnerTopology.ok&&
  currentResidenceId(game)===legacyOwnerTopology.mapping.dwellingId&&
  (!mobR4QA||independentStorageSession?.root===game&&!independentStorageSession.locked)};
}
const queueStopGate=createOrdinaryStopGate(()=>stopContext('queue'));
const profileStopGate=createOrdinaryStopGate(()=>stopContext('profile'));
function clearStopGates(){queueStopGate.clear();profileStopGate.clear();}
function lockIndependentStorage(){
  markOwnerStorageLocked();independentStorageSession?.lock();
  if(isIndependentIntegratedHousehold(game))setIndependentHouseholdControls(game,{paused:true});
  if(independentStorageSession?.format==='city')saveRecoveryUI.open({reason:'city-save-conflict'});
}
beforeCityRecoveryRestore=()=>{
 markOwnerStorageLocked();retireOwnerReadForReload();
 independentStorageSession?.retire?.();
};

// Backup operations may lock the native session internally before any storage event.
// This bridge reads only the native in-memory flag; no extra storage verification.
function propagateIndependentStorageLock(){
 if(!mobR4QA||!independentStorageSession?.locked)return;
 if(independentStorageSession.uncertain)fenceUncertainBoundWrite();else lockIndependentStorage();
}
// All normal autosaves and detached editor transactions share this boundary.
// A QA root cannot enter the v1 serializer even on an accidental old caller.
let careerApplicationWriting=false,queueEditWriting=false;
// Installed only by the real lot-editor handlers after native boot.
let writeLiveEditorCandidate=null;
const queueEditWriteToken=Object.freeze({});
const careerApplicationWriteToken=Object.freeze({});
function writeGameCandidate(next=game,permit=null){
 if(careerApplicationWriting&&permit!==careerApplicationWriteToken)return {ok:false,reason:'storage-busy'};
 if(queueEditWriting&&permit!==queueEditWriteToken)return {ok:false,reason:'storage-busy'};
 if(!canWriteGameSave())return {ok:false,reason:'storage-locked'};
 if(!mobR4QA){
  // A tab opened before activation must never overwrite the source of a
  // newer registry session. No destructive fallback on a stale tab.
  try{if(localStorage.getItem(registryReleaseKey)!==null){markOwnerStorageLocked();return {ok:false,reason:'registry-active-in-another-tab'};}}
  catch{markOwnerStorageLocked();return {ok:false,reason:'storage-locked'};}
  const result=writeV1Save(localStorage,SAVE_KEY,next);
  if(result.reason==='uncertain-write')fenceUncertainV1Write();
  return result;
 }
 if(!independentStorageSession||!isIndependentIntegratedHousehold(game))return {ok:false,reason:'storage-locked'};
 const result=next===game?independentStorageSession.write(game):independentStorageSession.format==='city'
  ?writeLiveEditorCandidate?.(next)??{ok:false,reason:'editor-unavailable'}
  :independentStorageSession.writeSharedEdit(game,next);
 if(!result.ok&&!independentStorageSession.verify())propagateIndependentStorageLock();
 return result;
}
function verifyIndependentStorage(){
 if(!saveWriteLease)return;
 if(mobR4QA&&independentStorageSession&&!independentStorageSession.verify())propagateIndependentStorageLock();
 if(!mobR4QA){try{if(localStorage.getItem(registryReleaseKey)!==null)markOwnerStorageLocked();}catch{markOwnerStorageLocked();}}
}
window.addEventListener('storage',event=>{
 if(event.key===null||event.key===SAVE_KEY||event.key===mobR4Key||event.key===registryReleaseKey)verifyIndependentStorage();
});
window.addEventListener('pageshow',verifyIndependentStorage);
// The same grant survives registry activation until this document leaves.
function retireSaveLease(){
 if(!saveWriteLease)return;
 retireOwnerReadForReload();
 saveWriteLease=false;saveLeaseRetired=true;
 const release=releaseSaveLease;releaseSaveLease=null;release?.();
}
window.addEventListener('pageshow',event=>{
 if(event.isTrusted&&event.persisted&&saveLeaseRetired)location.reload();
});
let saveFailureNotified=false;
function save(silent = false) {
  if(careerApplicationWriting||queueEditWriting)return false;
  if(!canWriteGameSave()){
    if(saveStorageLocked&&!silent)toast((v1WriteUncertain||boundWriteUncertain)?'Запись заблокирована: результат предыдущего сохранения не подтверждён. Перезагрузите игру.':'Сохранение заблокировано: исходный файл не будет перезаписан');
    return false;
  }
  let result;
  try {result=writeGameCandidate(game);}
  catch {result={ok:false,reason:'unavailable'};}
  if(result.ok){
    saveFailureNotified=false;
    const nextKeys=new Set(biographyFactKeys(game));
    const added=[...nextKeys].filter(k=>!savedBiographyKeys.has(k));savedBiographyKeys=nextKeys;
    if(added.length)toast('Биография · '+BIOGRAPHY_DEFINITIONS[added[0].split(':').at(-1)]+(added.length>1?' и ещё '+(added.length-1):''));
    if(!silent)toast('Игра сохранена на этом устройстве');
    return true;
  }
  // The uncertainty fence already reported its own failure, including silent saves.
  if(result.reason==='uncertain-write')return false;
  // A failed autosave is not a success. Warn once without flooding the HUD.
  if(!silent||!saveFailureNotified){
    toast(result.reason==='quota'
      ?'Недостаточно места для сохранения'
      :'Не удалось подтвердить сохранение');
  }
  saveFailureNotified=true;
  return false;
}
// GC-04/09: do not retrofit charges onto already queued or unfinished legacy art.
function tryEnableArtMarket(){
  if(game.artMarket)return true;
  if(!canWriteGameSave()||!enableArtMarketPilot(game))return false;
  if(!save(true)){delete game.artMarket;return false;}
  return true;
}
const ART_REASON={
 'active-painting':'Сначала закончите текущую картину',
 'order-unavailable':'Заказ сейчас недоступен',
 'collection-full':'Коллекция заполнена — доступна бесплатная практика',
 'insufficient-credits':'Недостаточно средств на материалы',
 'no-demand':'Покупателей пока нет',
 'wallet-limit':'Кошелёк заполнен',
 'stale-quote':'Цена изменилась — проверьте предложение',
 'invalid-market':'Рынок пока недоступен'
};
const artReason=reason=>ART_REASON[reason]||'Условия изменились — выберите действие заново';
// All local checkouts use native projections and the existing confirmed writer.
let economyWriting=false;
function executeLocalEconomy(actorId,command){
 if(economyWriting||careerApplicationWriting||queueEditWriting||!canWriteGameSave()||
    !legacyOwnerTopology.ok||activeHudResident()!==actorId||dialogueNeedsDecision(game)||
    buildMode||furnishMode||outdoorMode)return {ok:false,reason:'economy-unavailable'};
 const mapping=legacyOwnerTopology.mapping;
 const ownerToken=captureNativeEffectOwner(game,legacyOwnerTopology);
 const token=captureEconomyIntent(game,actorId,mapping,command,ownerToken);
 if(!token)return {ok:false,reason:'economy-unavailable'};
 economyWriting=true;
 try{
  let result;
  if(mobR4QA){
   if(independentStorageSession?.root!==game||independentStorageSession.initial)return {ok:false,reason:'storage-locked'};
   result=independentStorageSession.checkoutEconomy(game,token,mapping);
   if(!result.ok&&!independentStorageSession.verify())propagateIndependentStorageLock();
  }else result=commitV1EconomyIntent(token,game,mapping,next=>writeGameCandidate(next),fenceUncertainV1Write);
  if(!result.ok)return result;
  saveFailureNotified=false;
  try{updateFamilyBalance();}catch(error){console.warn('Economy presentation failed after commit',error);}
  return result;
 }finally{economyWriting=false;}
}
function buyReadyMeal(recipeId,channel,actorId=activeHudResident()){
 return executeLocalEconomy(actorId,{type:'ready',itemId:recipeId,channel});
}
function buyPantryDelivery(ingredientId,actorId=activeHudResident()){
 return executeLocalEconomy(actorId,{type:'pantry',itemId:ingredientId});
}
function buyHomeDelivery(itemId,actorId=activeHudResident()){
 return executeLocalEconomy(actorId,{type:'home',itemId});
}
// Fix the epoch at first migration, not on some later autosave after a phone date change.
// Save date/bill migrations only after graphics startup succeeds, never on a failed boot.
// W1-A.3 mobile calendar: one household date and one persistence root.
const datePanel=$('calendar-anchor-panel');
const calendarUI=createCalendarUI({
  host:document.querySelector('.app-shell'),getRoot:()=>game,
  setCalendar:calendar=>{const previous=game.calendar;game.calendar=calendar;if(!save(true)){game.calendar=previous;throw new Error('Не удалось сохранить календарь');}},
  saveFamily:()=>save(true),getActiveResident:activeHudResident,
  notify:toast,
  onClose:()=>$('calendar-anchor-toggle').setAttribute('aria-expanded','false'),
  onAnchor:()=>{datePanel.hidden=false;$('calendar-anchor-date').value=calendarAt(game.calendar,game.minutes).iso;
    $('calendar-anchor-toggle').setAttribute('aria-expanded','true');
    $('calendar-anchor-date').focus({preventScroll:true});}
});
function closeCalendarAnchorPanel(){datePanel.hidden=true;$('calendar-anchor-toggle').setAttribute('aria-expanded','false');}
$('calendar-anchor-toggle').addEventListener('click',()=>{
  setHomeOpen(false);setViewOpen(false);closeMindPanel();
  closeCalendarAnchorPanel();calendarUI.open();
  $('calendar-anchor-toggle').setAttribute('aria-expanded','true');
});
$('calendar-anchor-close').addEventListener('click',closeCalendarAnchorPanel);
$('calendar-anchor-apply').addEventListener('click',()=>{
  try{
    game.calendar=setCurrentCalendarDate(game.calendar,game.minutes,$('calendar-anchor-date').value);
    syncRecurringTasks(game);save(true);closeCalendarAnchorPanel();calendarUI.refresh();
    toast('Игровая дата: '+formatCalendarDay(calendarAt(game.calendar,game.minutes),{includeYear:true}));
  }catch{toast('Дату нельзя менять после планирования событий.');}
});
const taskLabel=task=>labelQueuedTask(game,task);
function localCommandOwner(id){
 if(!legacyOwnerTopology.ok||!canWriteGameSave()||buildMode||furnishMode||outdoorMode||
    (mobR4QA&&(independentStorageSession?.root!==game||independentStorageSession.locked)))return null;
 return captureLocalCommandOwner(game,id,legacyOwnerTopology.mapping);
}
function qualifiedLocalCommand(id,command){
 return qualifyLocalInteraction(localCommandOwner(id),game,legacyOwnerTopology.mapping,command);
}
function queueLocalSocial(id,target,actionId){
 const request={type:['talk','argue'].includes(actionId)?'social':'branch',targetId:target,actionId};
 return qualifiedLocalCommand(id,request).ok?queueAddressedSocial(game,id,target,actionId):null;
}
function queueLocalConversation(id,target,topicId){
 return qualifiedLocalCommand(id,{type:'conversation',targetId:target,topicId}).ok?
  queueAddressedConversation(game,id,target,topicId):null;
}
function queueLocalShared(id,target,mode,choiceId,targetInstanceId=null){
 const request={type:'shared',targetId:target,mode,choiceId,...(targetInstanceId?{targetInstanceId}:{})};
 return qualifiedLocalCommand(id,request).ok?queueAddressedShared(game,id,target,mode,choiceId,targetInstanceId):null;
}
function scheduleCommand(command,residentId=activeHudResident()){
  if(!residentIdsForSimulation(game).includes(residentId)||dialogueNeedsDecision(game)||buildMode||furnishMode||outdoorMode)return false;
  if(!residentAtHome(game,residentId)){toast('Для домашнего действия сначала вернись домой');return false;}
  if(['social','conversation','branch'].includes(command.type)&&socialCommandBlockedByWork(game,residentId,command)){
    toast('Общение недоступно: участник на работе или в дороге');return false;
  }
  if(!HOUSEHOLD_IDS.includes(activeHudResident())&&residentId!==activeHudResident()){
    toast('Выбран другой житель — выбери действие заново');
    return false;
  }
  if(command.type==='grill'){
    const actor=getActor(game,residentId);
    const point=grillApproach(game.world,command.instanceId);
    const level=currentSkillLevel(actor?.skills,HOBBY_SKILLS,COOKING_SKILL_ID);
    if(residentUnavailableForHome(game,residentId)||!point||
      !canGrillRecipe(game.kitchen,command.recipeId,level)||
      !findPath(actor.position,point,game.world)){
      toast('Гриль недоступен: проверь продукты, навык, место и проход');return false;
    }
  }
  if(command.type==='garden'){
    const actor=getActor(game,residentId);
    if(residentUnavailableForHome(game,residentId)||
      !playerMayClaimGarden(game,residentId,command.instanceId,command.actionId)||
      !gardenApproach(game.world,command.instanceId,actor.position)){
      toast('Садовое действие недоступно или грядка занята');return false;
    }
  }
  if(command.type==='outdoor'){
    const p=outdoorBenchApproach(game.world,command.instanceId);
    const actor=getActor(game,residentId);
    if(!p||!outdoorBenchAvailable(game,residentId,command.instanceId)||
      !findPath(actor.position,p,game.world)){
      toast('Скамейка недоступна или занята');return false;
    }
  }
  if(command.type==='pool'){
    const available=poolActionStatus(game,residentId,command.poolId,{
      actionId:command.actionId,fixtureId:command.fixtureId||null,targetId:command.targetId
    });
    if(residentUnavailableForHome(game,residentId)||!available.available){
      toast(residentUnavailableForHome(game,residentId)
        ?'Персонаж сейчас не на участке':available.reason);
      return false;
    }
  }
  if(command.type==='move'){
    const person=getActor(game,residentId);
    if(!person||residentUnavailableForHome(game,residentId)||
      !isWalkable(command.x,command.z,game.world)||
      !currentNativeLot()?.localRoute(person.position,{x:command.x,z:command.z})){
      toast('Путь к этой точке недоступен');return false;
    }
  }
  if(command.type==='object'||command.type==='activity'){
    if(game.artMarket&&command.type==='activity'&&command.activityId===PAINT_ACTIVITY_ID){
      const quote=artAdmissionQuote(game,residentId,command.paintMode,command.contentId);
      if(!quote.ok||quote.price!==command.paintExpectedPrice){
        toast(artReason(quote.reason||'stale-quote'));return false;
      }
    }
    const definition=command.type==='activity'
      ?getActivityDefinition(HOBBY_ACTIVITIES,command.activityId):null;
    const actionId=command.type==='activity'
      ?(definition?.requiredCapabilities.includes('music.playback')?'music':
        definition?.requiredCapabilities.includes('art.paint')?'paint':'hobby')
      :command.actionId;
    if(command.type==='object'&&actionId==='wash'&&!(game.kitchen?.dirtyDishes>0)){
      toast('Грязной посуды пока нет');return false;
    }
    if(command.type==='object'&&actionId==='cook'){
      const actor=getActor(game,residentId);
      const level=currentSkillLevel(actor.skills,HOBBY_SKILLS,COOKING_SKILL_ID);
      if(!canCookRecipe(game.kitchen,command.recipeId,level)){
        toast('Недостаточно продуктов, места для порций или навыка кулинарии');
        return false;
      }
    }
    if(command.type==='object'&&actionId==='dining'&&command.recipeId&&
      !hasKitchenServing(game.kitchen,command.recipeId)){
      toast('Выбранное блюдо закончилось в холодильнике');return false;
    }
    if(command.type==='object'&&actionId==='dining'&&command.autoTable===true){
      if(!nearestAvailableDiningTable(game,residentId)){
        toast('Для обеда нужны доступный обеденный стол и свободный стул');
        return false;
      }
      // The closest table is resolved again when the queued task starts.
    }else{
      const target=resolveActionFurniture(game.world,actionId,command.targetInstanceId);
      if(!target){toast('Этот предмет недоступен');return false;}
      command={...command,targetInstanceId:target.instanceId};
      if(command.type==='object'&&actionId==='cook'&&
        !chooseKitchenPlan(game.world,getActor(game,residentId).position,target.instanceId)){
        toast('Для готовки нужны доступные холодильник, рабочая поверхность и плита');
        return false;
      }
    }
    if(command.inventoryItemId&&!inventoryFor(game,residentId).some(item=>
      item.type==='book'&&item.id===command.inventoryItemId)){
      toast('Книга больше не принадлежит персонажу');return false;
    }
  }
  if(command.type==='shared'&&command.mode==='leisure'&&
    ['music','books'].includes(command.choiceId)){
    const station=resolveActionFurniture(game.world,
      command.choiceId==='music'?'music':'hobby',command.targetInstanceId);
    if(!station){toast('Нужен установленный предмет для совместного досуга');return false;}
    command={...command,targetInstanceId:station.instanceId};
  }
  // A physical gift has one ID and cannot be handed over twice.
  if(command.type==='shared'&&command.mode==='gift'&&(
    pendingActions(game.actionQueues,residentId).some(x=>
      x.type==='shared'&&x.mode==='gift'&&x.choiceId===command.choiceId)||
    (game.socialAction?.initiator===residentId&&
      game.socialAction?.shared?.mode==='gift'&&
      game.socialAction.shared.choiceId===command.choiceId))){
    toast('Этот подарок уже ожидает передачи');return false;
  }
  const queued=command.type==='pool'?{...command,queuedAt:game.minutes}:command;
  const admitted=qualifiedLocalCommand(residentId,queued);
  if(!admitted.ok){toast('Действие недоступно: проверь персонажа и цель',{record:false});return false;}
  const task=enqueueAction(game.actionQueues,admitted.residentId,admitted.command);
  if(!task){
    toast(pendingActions(game.actionQueues,residentId).length>=MAX_ACTION_QUEUE
      ?'План заполнен: убери ненужное задание в «Плане»'
      :'Действие недоступно: проверь предмет, цель или условия');
    return false;
  }
  // A manual task has authority over the addressed person's spontaneous
  // action, including being the partner of an autonomous conversation.
  // Don't cancel anything if enqueue failed; keep older MANUAL plans intact.
  onManualCommandQueued(preemptAutomaticForManual(game,residentId));
  // If the player claims a plot currently used autonomously by the OTHER
  // resident, the automatic task yields after (never before) successful enqueue.
  if(command.type==='garden')for(const otherId of residentIdsForSimulation(game)){
    const other=getActor(game,otherId);
    if(other?.action?.id==='garden'&&other.action.automatic===true&&
      other.action.targetInstanceId===command.instanceId)
      onManualCommandQueued(preemptAutomaticForManual(game,otherId));
  }
  // One common, nonblocking receipt after an explicit furniture, ground or
  // outdoor confirmation. The pending entry is counted exactly once.
  renderQueuePanel(true);
  const position=pendingActions(game.actionQueues,residentId)
    .findIndex(entry=>entry.seq===task.seq)+1;
  const receipt=commandReceipt(residentDisplayName(game,residentId)||getActorName(residentId),
    taskLabel({...task,residentId}),position);
  $('queue-feedback').textContent=receipt;
  const receiptEl=$('queue-receipt');
  receiptEl.textContent=receipt;receiptEl.hidden=false;
  if(queueReceiptTimer!==null)clearTimeout(queueReceiptTimer);
  queueReceiptTimer=setTimeout(()=>{receiptEl.hidden=true;queueReceiptTimer=null;},4200);
  save(true);
  if(command.type!=='object'&&command.type!=='activity'){
    // A confirmed queue entry closes only presentation, never the action.
    socialContextVisible=false;socialAnchor=null;
    socialMenuCategory=null;conversationTopicPicker=false;sharedPicker=false;branchPicker=false;
    renderSocialContext();renderSocialMenu();renderConversationPanel();renderSharedPanel();
  }
  return true;
}
function queuedSocial(kind,extra={}){
  if(independentRuntime()){openRelationshipCard();return false;}
  const targetId=game.selectedSim==='alex'?'mira':'alex';
  return scheduleCommand({type:kind==='talk'||kind==='argue'?'social':kind,
    targetId,...extra,...(kind==='talk'||kind==='argue'?{actionId:kind}:{})});
}
// Explanation reads only the selected actor's own verified state and viewpoint.
function closeInsightPanel(){
  insightOpen=false;
  $('insight-panel').hidden=true;
  $('insight-toggle').setAttribute('aria-expanded','false');
}
function renderInsightPanel(force=true){
  if(!insightOpen)return;
  const partnerId=independentRuntime()?residentIdsForSimulation(game).find(id=>id!==game.selectedSim):HOUSEHOLD_IDS.find(id=>id!==game.selectedSim);
  const info=residentMoodInsight(selectedActor(),{
    residentName:selectedName(),world:game.world,
    partnerName:partnerId?(residentDisplayName(game,partnerId)||getActorName(partnerId)):null,
    relationLabel:partnerId
      ?relationSummary(game.socialGraph,game.selectedSim,partnerId)?.label:null,
    perspective:independentRuntime()?(partnerId?getPair(game.socialGraph,game.selectedSim,partnerId)?.views?.[game.selectedSim]:null):getPerspective(game,game.selectedSim)
  });
  const reason=currentAutonomyReason(game,game.selectedSim,selectedActor());
  const key=JSON.stringify([game.selectedSim,info,reason]);
  if(!force&&key===insightDisplayKey)return;
  insightDisplayKey=key;
  $('insight-title').textContent='Почему '+info.name+' так себя чувствует?';
  $('insight-summary').textContent=info.mood+' · '+info.summary;
  const reasonEl=$('insight-action-reason');
  reasonEl.hidden=!reason;
  reasonEl.textContent=reason?'Почему действует сам: '+reason:'';
  const list=$('insight-causes');list.replaceChildren();
  for(const item of info.needs){
    const card=document.createElement('div');card.className='insight-cause';
    const glyph=document.createElement('span');glyph.className='insight-cause-symbol';
    glyph.setAttribute('aria-hidden','true');glyph.textContent=item.symbol;
    const content=document.createElement('span');content.className='insight-cause-text';
    const title=document.createElement('strong');title.textContent=item.title;
    const detail=document.createElement('small');detail.textContent=item.detail;
    content.append(title,detail);card.append(glyph,content);list.append(card);
  }
  // M5 ambient causes are calculated from actual F1-layout instances.
  const ambient=$('insight-environment');
  ambient.replaceChildren();ambient.hidden=!info.environment?.length;
  for(const cause of info.environment||[]){
    const line=document.createElement('div');line.className='insight-cause';
    const glyph=document.createElement('span');glyph.className='insight-cause-symbol';
    glyph.setAttribute('aria-hidden','true');glyph.textContent=cause.symbol;
    const copy=document.createElement('span');copy.className='insight-cause-text';
    const title=document.createElement('strong');title.textContent=cause.title;
    const detail=document.createElement('small');detail.textContent=cause.detail;
    copy.append(title,detail);line.append(glyph,copy);ambient.append(line);
  }
  const feeling=$('insight-feeling');
  feeling.replaceChildren();feeling.hidden=!info.feeling;
  if(info.feeling){
    const title=document.createElement('strong');title.textContent=
      info.feeling.symbol+' '+info.feeling.title;
    const detail=document.createElement('small');detail.textContent=info.feeling.detail;
    feeling.append(title,detail);
  }
  const relationship=$('insight-relationship');
  relationship.replaceChildren();relationship.hidden=!info.relation;
  if(info.relation){
    const title=document.createElement('strong');
    title.textContent=info.relation.title+' · '+info.relation.status;
    const detail=document.createElement('small');
    detail.textContent=info.relation.recent;
    relationship.append(title,detail);
  }
  $('insight-guidance').textContent=info.guidance;
}
$('insight-toggle').addEventListener('click',()=>{
  if(dialogueNeedsDecision(game))return;
  const open=!insightOpen;
  if(open){
    setHomeOpen(false);setViewOpen(false);closeSocialContext();closeMindPanel();select(null);
    queueVisible=false;renderQueuePanel(true);
  }
  insightOpen=open;
  $('insight-panel').hidden=!insightOpen;
  $('insight-toggle').setAttribute('aria-expanded',String(insightOpen));
  if(insightOpen)renderInsightPanel(true);
});
$('insight-close').addEventListener('click',()=>{
  closeInsightPanel();(r91Hud?.moodButton()||$('insight-toggle')).focus({preventScroll:true});
});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&insightOpen&&!dialogueNeedsDecision(game)){
    event.preventDefault();closeInsightPanel();
    (r91Hud?.moodButton()||$('insight-toggle')).focus({preventScroll:true});
  }
},true);

// H4 — read-only projection of saved personal XP into an accessible tab.
let mindTab='overview',skillProfileKey='',mindInspectResident=game.selectedSim;
// LP11: owner-scoped display, re-render only when the actual interest list changes.
function renderLearnedInterests(container,id){
 const actor=getActor(game,id),rows=acquiredHobbyInterests(actor,id,game.minutes);
 const key=JSON.stringify([id,rows]);
 if(container.dataset.interestKey===key)return;
 container.dataset.interestKey=key;container.hidden=!rows.length;
 container.replaceChildren();
 if(!rows.length)return;
 const title=document.createElement('span');title.className='eyebrow';title.textContent='НОВЫЕ УВЛЕЧЕНИЯ';
 container.append(title);
 for(const row of rows){
   const button=document.createElement('button');button.type='button';
   button.textContent=row.label+' · убрать';button.setAttribute('aria-label','Убрать приобретённое увлечение: '+row.label);
   button.addEventListener('click',()=>{
     if(dialogueNeedsDecision(game)||!canWriteGameSave()||
       (container.id==='mind-learned-interests'?mindInspectResident!==id:activeHudResident()!==id))return;
     const actor=getActor(game,id);
     if(!actor)return;
     const before=actor.hobbyHabits;
     if(!removeAcquiredHobby(actor,id,row.tag,game.minutes))return;
     if(!save(true)){actor.hobbyHabits=before;return;}
     renderLearnedInterests(container,id);
   });
   container.append(button);
 }
}
function renderMindIdentity(){
 const actor=getActor(game,mindInspectResident),id=mindInspectResident;
 renderPersonalAspiration($('mind-aspiration-card'),id);
  renderBiography($('mind-biography-tab'),game,id);
 $('mind-person').textContent=getActorName(id).toUpperCase()+' / ЛИЧНОСТЬ';
 $('mind-panel').setAttribute('aria-label','Карточка персонажа: '+getActorName(id));
 $('mind-view-note').textContent=id===game.selectedSim
  ?'Просмотр и управление: '+getActorName(id)
  :'Просмотр: '+getActorName(id)+' · команды остаются у '+selectedName();
 for(const member of HOUSEHOLD_IDS)
  $('mind-view-'+member).setAttribute('aria-pressed',String(member===id));
 $('mind-traits-label').textContent=traitLabels(actor.personality).join(' · ')||'Характер не выбран';
 const likes=interestLabels(actor.personality,'likes'),dislikes=interestLabels(actor.personality,'dislikes');
 $('mind-preferences-label').textContent=
  (likes.length?'Любит: '+likes.join(', '):'')+
  (dislikes.length?' · Не любит: '+dislikes.join(', '):'');
 renderLearnedInterests($('mind-learned-interests'),id);
}
for(const id of HOUSEHOLD_IDS)$('mind-view-'+id).addEventListener('click',()=>{
 if(dialogueNeedsDecision(game))return;
 mindInspectResident=id;skillProfileKey='';
 // The former resident's active wish control must never remain tappable,
 // even during the 140ms HUD refresh interval on Safari.
 $('wish-do-btn').disabled=true;
 renderMindIdentity();renderSkillsTab(true);if(mindTab==='opportunities')refreshOpportunities($('mind-opportunities-tab'),mindInspectResident,true);
});

function renderSkillsTab(force=false){
  if(mindTab!=='skills'||$('mind-panel').hidden)return;
  const actor=getActor(game,mindInspectResident),rows=skillProfileRows(actor.skills,HOBBY_SKILLS);
  const offers=game.artMarket?(actor.createdWorks||[]).map(work=>{
    const q=quoteArtSale(game,mindInspectResident,work.id);
    return q.ok?[q.kind,q.amount]:q.reason;
  }):null;
  const key=JSON.stringify([mindInspectResident,rows,actor.action?.phase,game.socialAction?.phase,actor.createdWorks,offers]);
  if(!force&&skillProfileKey===key)return;
  skillProfileKey=key;
  const list=$('mind-skills-list');list.replaceChildren();
  for(const skill of rows){
    const card=document.createElement('article');card.className='skill-card';
    const header=document.createElement('div');header.className='skill-card-head';
    const title=document.createElement('strong');title.textContent=skill.label;
    const level=document.createElement('span');level.className='skill-card-level';
    level.textContent='Уровень '+skill.level+'/'+skill.maxLevel;
    header.append(title,level);
    const track=document.createElement('div');track.className='skill-card-progress';
    track.setAttribute('role','progressbar');track.setAttribute('aria-label','Прогресс: '+skill.label);
    track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');
    track.setAttribute('aria-valuenow',String(skill.percentage));
    track.setAttribute('aria-valuetext',skill.mastered?'Максимальный уровень':
      'Уровень '+skill.level+', '+Math.floor(skill.xp)+' из '+skill.next+' опыта');
    const fill=document.createElement('i');fill.style.width=skill.percentage+'%';track.append(fill);
    const status=document.createElement('div');status.className='skill-card-detail';
    status.textContent=skill.mastered?'Мастерство освоено · '+Math.floor(skill.xp)+' опыта':
      Math.floor(skill.xp)+' / '+skill.next+' опыта · осталось '+Math.ceil(skill.next-skill.xp);
    const reading=skill.id===READING_SKILL_ID&&(
      (actor.action?.id==='hobby'&&actor.action.phase==='using')||
      (game.socialAction?.shared?.choiceId==='books'&&game.socialAction.phase==='using'));
    const hint=document.createElement('p');hint.className='skill-card-hint';
    hint.textContent=(reading?'📖 Сейчас практикуется. ':'')+skill.hint;
    card.append(header,track,status,hint);
    const unlocks=document.createElement('div');unlocks.className='skill-unlocks';
    for(const item of skill.unlocks){
      const line=document.createElement('div');line.className='skill-unlock';
      line.dataset.unlocked=String(item.unlocked);
      line.textContent=item.unlocked?'✓ Освоено: '+item.label:
        '🔒 На уровне '+item.minLevel+' откроется: '+item.label;
      unlocks.append(line);
    }
    card.append(unlocks);list.append(card);
  }
  renderPaintingPortfolio($('mind-painting-works'),actor,mindInspectResident,mindInspectResident===game.selectedSim,()=>renderSkillsTab(true));
}
function renderPaintingPortfolio(portfolio,actor,ownerId,canControl,refresh){
  const renderedRoot=game;
  const works=Array.isArray(actor.createdWorks)?actor.createdWorks:[];
  portfolio.replaceChildren();
  const heading=document.createElement('strong');
  heading.textContent='Картины · '+works.length+'/24';
  portfolio.append(heading);
  if(!works.length){const empty=document.createElement('p');
    empty.textContent='Пока пусто. Купи мольберт и закончи рисунок.';
    portfolio.append(empty);
  }
  for(const work of [...works].reverse()){
    const item=document.createElement('div');item.className='skill-work';
    const status=work.location==='wall'?'На стене · место '+(work.wallSlot+1):
      work.location==='inventory'?'В инвентаре':
      work.location==='studio'?'В комнате':'Старая коллекция';
    const name=document.createElement('div');
    name.textContent=(PAINT_SUBJECTS[work.contentId]?.label||'Картина')+
      ' · качество '+work.quality+'/100 · '+status;
    item.append(name);
    if(!canControl){portfolio.append(item);continue;}
    const actions=document.createElement('div');actions.className='skill-work-actions';
    const command=(label,operation,slot=null,offer=null)=>{
      const button=document.createElement('button');
      button.type='button';button.textContent=label;
      const currentOwner=()=>button.isConnected&&game===renderedRoot&&canWriteGameSave()&&
        activeHudResident()===ownerId&&activeResidentActor(game,ownerId)===actor&&
        legacyOwnerTopology.ok&&currentResidenceId(game)===legacyOwnerTopology.mapping.dwellingId;
      button.addEventListener('click',()=>{
        if(!currentOwner())return;
        if(operation==='sell'&&game.artMarket){
          const owner=ownerId;
          if(owner!==work.ownerId||!offer?.ok)return;
          if(!window.confirm((offer.kind==='commission'?'Выполнить заказ за ':'Продать картину за ')+
            offer.amount+' кр.?'+(offer.belowMaterialCost?' Цена ниже стоимости материалов.':'')))return;
          if(!currentOwner())return;
          const tx=projectArtSale(game,owner,work.id,offer);
          if(!tx.ok){toast(artReason(tx.reason));refresh();return;}
          const a=getActor(game,owner),old={shop:game.shop,financialHistory:game.financialHistory,artMarket:game.artMarket,works:a.createdWorks,tasks:game.recurringTasks,aspirations:game.lifeAspirations,biography:game.lifeBiography,stories:game.lifeStories,chains:game.lifeChains};
          game.shop=tx.shop;game.financialHistory=tx.financialHistory;game.artMarket=tx.artMarket;a.createdWorks=tx.works;
          recordAspirationIncome(game,tx.entry,work);
          recordBiographySale(game,tx.entry,work);
          recordTaskOutcome(game,owner,'sale',tx.entry.id);
          if(!save(true)){
            game.shop=old.shop;game.financialHistory=old.financialHistory;game.artMarket=old.artMarket;a.createdWorks=old.works;game.recurringTasks=old.tasks;
            if(old.aspirations)game.lifeAspirations=old.aspirations;else delete game.lifeAspirations;
            if(old.biography)game.lifeBiography=old.biography;else delete game.lifeBiography;
            if(old.stories)game.lifeStories=old.stories;else delete game.lifeStories;
            if(old.chains)game.lifeChains=old.chains;else delete game.lifeChains;
            refresh();return;
          }
          updateFamilyBalance();refresh();toast('Картина продана · +'+tx.amount+' кр.');return;
        }
        if(operation==='sell'&&!window.confirm('Продать картину за '+
          paintingResaleCredits(work)+' пробных кредитов?'))return;
        if(!currentOwner())return;
        const result=transactPainting(game,ownerId,work.id,operation,slot===null
          ?null:Number(slot.value));
        if(!result.ok){toast('Картина: действие недоступно ('+result.reason+')');return;}
        const finance=operation==='sell'
          ?recordFinanceChange(game,result.shop,{kind:'art-sale',
            sourceId:work.id,actorId:ownerId,
            atGameMinute:Math.floor(game.minutes),
            receiptId:'art:'+ownerId+':'+work.id})
          :null;
        if(finance&&!finance.ok){toast('Не удалось записать доход от картины');return;}
        const person=getActor(game,ownerId),old={works:person.createdWorks,shop:game.shop,history:game.financialHistory,tasks:game.recurringTasks,aspirations:game.lifeAspirations,biography:game.lifeBiography,stories:game.lifeStories,chains:game.lifeChains};
        person.createdWorks=result.works;
        if(result.shop)game.shop=finance?.shop||result.shop;
        if(finance){
          game.financialHistory=finance.financialHistory;
          if(finance.recorded){recordAspirationIncome(game,finance.entry,work);recordBiographySale(game,finance.entry,work);recordTaskOutcome(game,ownerId,'sale',finance.entry.id);}
        }
        if(operation==='hang')recordBiographyDisplay(game,ownerId,work);
        if(!save(true)){
          person.createdWorks=old.works;game.shop=old.shop;game.financialHistory=old.history;game.recurringTasks=old.tasks;
          if(old.aspirations)game.lifeAspirations=old.aspirations;else delete game.lifeAspirations;
            if(old.biography)game.lifeBiography=old.biography;else delete game.lifeBiography;
            if(old.stories)game.lifeStories=old.stories;else delete game.lifeStories;
            if(old.chains)game.lifeChains=old.chains;else delete game.lifeChains;
          refresh();return;
        }
        updateFamilyBalance();refresh();
        toast(operation==='sell'?'Картина продана · +'+result.amount+' кредитов':
          operation==='hang'?'Картина на стене':
          'Картина в личном инвентаре');
      });
      actions.append(button);return button;
    };
    if(work.location==='studio'||!work.kind)command('📦 В инвентарь','store');
    if(work.location==='wall')command('Снять со стены','store');
    if(work.location==='inventory'){
      const free=availablePaintingWallSlots(game),slots=document.createElement('select');
      slots.setAttribute('aria-label','Место картины на стене');
      for(const slot of free){
        const option=document.createElement('option');option.value=String(slot.id);
        option.textContent=slot.label;slots.append(option);
      }
      if(free.length){actions.append(slots);command('Повесить','hang',slots);}
      else{const note=document.createElement('small');note.textContent='Свободных мест нет';
        actions.append(note);}
      if(game.artMarket){
        const q=quoteArtSale(game,ownerId,work.id);
        const button=command(q.ok?(q.kind==='commission'?'Сдать заказ':'Продать')+' · +'+q.amount+' кр.':artReason(q.reason),'sell',null,q);
        button.disabled=!q.ok;
      }else command('Продать · +'+paintingResaleCredits(work),'sell');
    }
    item.append(actions);portfolio.append(item);
  }
}
// LS-02: offer projection only; commands use the existing manual path.
let opportunityRefreshKey='',opportunityMarkBucket=-1,opportunityMarkRoot=null,opportunityBadgeKey='',opportunityBadgeActor=null;
function refreshOpportunityMark(){
 if(opportunityMarkRoot!==game){opportunityMarkRoot=game;opportunityMarkBucket=-1;opportunityBadgeKey='';}
 const bucket=Math.floor(game.minutes/30);
 if(!game.paused&&canWriteGameSave()&&bucket!==opportunityMarkBucket){
  opportunityMarkBucket=bucket;const old=game.lifeOpportunities;
  if(markNewOpportunity(game)&&!save(true)){if(old)game.lifeOpportunities=old;else delete game.lifeOpportunities;}
 }
 const badgeKey=JSON.stringify([Math.floor(game.minutes/5),game.paused,game.lifeOpportunities]);
 if(opportunityBadgeKey!==badgeKey){opportunityBadgeKey=badgeKey;opportunityBadgeActor=unreadOpportunityActor(game);}
 const marked=opportunityBadgeActor;
 for(const row of residentRoster(game,activeHudResident())){const b=$('pick-'+row.id);if(b)b.dataset.opportunityNew=String(marked===row.id);}
 $('mind-toggle').dataset.opportunityNew=String(marked===activeHudResident());
}
function acknowledgeOpportunity(id){
 const old=game.lifeOpportunities;
 if(readOpportunityMarker(game,id)&&!save(true)){if(old)game.lifeOpportunities=old;else delete game.lifeOpportunities;}
}
function refreshOpportunities(host,id,force=false){
 if(!host||host.hidden)return;
 const k=JSON.stringify([host.id,id,activeHudResident(),Math.floor(game.minutes/5),game.paused]);
 if(!force&&opportunityRefreshKey===k)return;opportunityRefreshKey=k;
 if(activeHudResident()===id)acknowledgeOpportunity(id);
 renderOpportunities(host,game,id,activeHudResident()===id,handleOpportunity);
}
function handleOpportunity(id,key,mode){
 if(activeHudResident()!==id||dialogueNeedsDecision(game)||buildMode||furnishMode||outdoorMode)return;
 const host=HOUSEHOLD_IDS.includes(id)?$('mind-opportunities-tab'):extraOpportunitiesBody;
 const old=game.lifeOpportunities;
 if(mode==='toggle'||mode==='later'||mode==='dismiss'){
  const changed=mode==='toggle'?setOpportunitiesEnabled(game,!opportunitiesEnabled(game)):decideOpportunity(game,id,key,mode);
  if(changed&&!save(true)){if(old)game.lifeOpportunities=old;else delete game.lifeOpportunities;}
  refreshOpportunities(host,id,true);return;
 }
 if(game.paused)return;
 const o=opportunityRows(game,id).find(x=>x.key===key);
 if(!o){refreshOpportunities(host,id,true);return;}
 if(o.kind==='sale'){setMindTab('skills');$('mind-painting-works').scrollIntoView({block:'nearest'});return;}
 if(o.kind==='drawing'&&HOUSEHOLD_IDS.includes(id)){select('paint',o.instanceId);return;}
 let accepted=false;
 if(o.kind==='drawing'){
  const q=artAdmissionQuote(game,id,'practice',PAINT_CONTENT_IDS[0]);
  if(q.ok)accepted=scheduleCommand({type:'activity',activityId:PAINT_ACTIVITY_ID,contentId:PAINT_CONTENT_IDS[0],targetInstanceId:o.instanceId,paintMode:'practice',paintExpectedPrice:0},id);
 }else if(HOUSEHOLD_IDS.includes(id)&&HOUSEHOLD_IDS.includes(o.target)){
  accepted=scheduleCommand({type:o.kind==='intro'?'social':'branch',targetId:o.target,actionId:o.kind==='intro'?'talk':'rival.truce'},id);
 }else{
  accepted=!!queueLocalSocial(id,o.target,o.kind==='intro'?'talk':'rival.truce');
  if(accepted){save(true);renderQueuePanel(true);}
 }
 if(accepted){rememberOpportunity(game,o,'queued');if(!save(true)){if(old)game.lifeOpportunities=old;else delete game.lifeOpportunities;}}
 refreshOpportunities(host,id,true);
}

function setMindTab(tab){
  if(tab==='skills')tryEnableArtMarket();
  mindTab=['skills','biography','opportunities'].includes(tab)?tab:'overview';
  for(const name of ['overview','skills','biography','opportunities']){
    const chosen=mindTab===name,b=$('mind-tab-'+name);
    b.setAttribute('aria-selected',String(chosen));b.tabIndex=chosen?0:-1;
    $(name==='overview'?'mind-overview':'mind-'+name+'-tab').hidden=!chosen;
  }
  if(mindTab==='biography'||mindTab==='opportunities')$('mind-panel').scrollTop=0;
  renderSkillsTab(true);
  renderBiography($('mind-biography-tab'),game,mindInspectResident);
  if(mindTab==='opportunities')refreshOpportunities($('mind-opportunities-tab'),mindInspectResident,true);
}
for(const tab of ['overview','skills','biography','opportunities'])
  $('mind-tab-'+tab).addEventListener('click',()=>setMindTab(tab));
/** Keep existing option nodes stable while Safari's native picker is open. */
function updateReadingContentChoice(){
  const select=$('reading-content-select');
  const progress=contextActor().skills;
  for(const book of READING_BOOKS){
    let option=[...select.options].find(item=>item.value===book.id);
    if(!option){
      option=document.createElement('option');
      option.value=book.id;
      select.append(option);
    }
    const unlocked=canReadHobbyContent(progress,book.id);
    const label=book.label+' · '+(unlocked
      ?'доступно'
      :'откроется на уровне '+book.minLevel);
    if(option.textContent!==label)option.textContent=label;
    if(option.disabled===unlocked)option.disabled=!unlocked;
  }
  if(!canReadHobbyContent(progress,select.value))select.value=READING_CONTENT_ID;
}
updateReadingContentChoice();
function closeMindPanel() {
  profileStopGate.clear();
  $('mind-panel').hidden = true;
  casDetailsOpenId=null;
  const extra=$('cas-resident-details');if(extra)extra.hidden=true;
  $('mind-toggle').setAttribute('aria-expanded', 'false');
}
$('mind-toggle').addEventListener('click', () => {
  if(independentRuntime()||!HOUSEHOLD_IDS.includes(activeHudResident())){
    if(dialogueNeedsDecision(game))return;
    const open=casDetails.hidden;
    closeMindPanel();if(open){setHomeOpen(false);closeInsightPanel();setViewOpen(false);closeSocialContext();queueVisible=false;renderQueuePanel(true);select(null);casDetailsOpenId=activeHudResident();}
    renderCasDetails(true);return;
  }
  if(dialogueNeedsDecision(game))return;
  const open = $('mind-panel').hidden;
  if(open){mindInspectResident=game.selectedSim;renderMindIdentity();}
  $('mind-panel').hidden = !open;
  $('mind-toggle').setAttribute('aria-expanded', String(open));
  if (open){
    setHomeOpen(false);closeInsightPanel();setViewOpen(false);closeSocialContext();
    queueVisible=false;renderQueuePanel(true);select(null);
  }
});
$('mind-close').addEventListener('click', closeMindPanel);
$('wish-do-btn').addEventListener('click', () => {
  if(mindInspectResident!==game.selectedSim||dialogueNeedsDecision(game))return;
  const id = selectedActor().mind?.wish?.id;
  const command=id==='pool.swim'?poolWishCommand(game,game.selectedSim):
    id?.startsWith('garden.')?gardenWishCommand(game,game.selectedSim):
    id?{type:'object',actionId:id}:null;
  if (command && scheduleCommand(command)) {
    closeMindPanel();
    toast(selectedName()+': в очереди желание — '+WISHES[id].label.toLowerCase());
  }
});
const fridgeR2UI=createFridgeR2UI({
  document,
  readModel:()=>fridgeViewModel(game,currentSkillLevel(
    contextActor().skills,HOBBY_SKILLS,COOKING_SKILL_ID)),
  readName:()=>hudName(),
  onAction:(kind,id)=>{
    if(selected!=='fridge')return;
    // Preserve the existing authoritative queue and financial handlers.
    // Every click remains subject to their live stock, wallet and save guards.
    if(kind==='snack')$('action-button').click();
    else if(kind==='eat'){
      if(!hasKitchenServing(game.kitchen,id)){
        toast('Порция уже недоступна');return;
      }
      $('fridge-prepared-select').value=id;
      $('fridge-lunch-button').click();
    }else if(kind==='cook'){
      $('cooking-recipe-select').value=id;
      $('fridge-cook-button').click();
    }else if(kind==='buy-ready'){
      $('fridge-ready-select').value=id;
      $('fridge-ready-buy-button').click();
    }else if(kind==='buy-staples'){
      $('fridge-staple-select').value=id;
      $('fridge-buy-button').click();
    }
  }
});
const renderFridgeR2=()=>fridgeR2UI.render();
function select(id,instanceId=null) {
  if(id&&(!residentAtHome(game,activeHudResident())||residentUnavailableForHome(game,activeHudResident()))){toast('Персонаж сейчас не на участке');return;}
  if (id){
    closeInsightPanel();closeMindPanel();closeSocialContext();setViewOpen(false);
    queueVisible=false;renderQueuePanel(true);
  }
  const wasFridge=selected==='fridge';
  selected = id;
  fridgeR2UI.show(id==='fridge',{reset:!wasFridge});
  selectedFurnitureInstanceId=id&&typeof instanceId==='string'?instanceId:null;
  for(const button of markers.values())updateMarkerSelection(button);
  $('action-sheet').hidden = !id;
  $('hint').hidden = Boolean(id);
  if (!id) return;
  $('action-category').textContent = META[id].category;
  $('action-title').textContent = META[id].title;
  $('action-recipient').textContent=offerForName(hudName());
  $('action-description').textContent = selectedFurnitureInstanceId
    ?(id==='bed'?'Сон в выбранной кровати · две независимые стороны и свой маршрут':
      id==='tv'?'Просмотр этого телевизора · с дивана, если он свободен и экран виден':
      id==='hobby'||id==='music'||id==='paint'||id==='seat'||id==='dining'||id==='cook'||id==='prep'||id==='wash'||UTILITY_ACTION_IDS.includes(id)?META[id].description:
      'Отдых на выбранном диване · собственный маршрут и место посадки')
    :META[id].description;
  if(['cook','fridge','dining','wash'].includes(id)){
    const k=kitchenSummary(game.kitchen);
    $('action-description').textContent+=' · Готовых порций: '+k.prepared+
      ' · Грязных тарелок: '+k.dirtyDishes+
      ' · Продукты (овощи/крупы/молоко): '+k.supplies+
      ' · Садовые травы: '+k.herbs+'/16';
  }
  $('fridge-prepared-field').hidden=id!=='fridge';
  $('fridge-staple-field').hidden=id!=='fridge';
  $('fridge-buy-button').hidden=id!=='fridge';
  $('fridge-ready-field').hidden=id!=='fridge';
  $('fridge-ready-buy-button').hidden=id!=='fridge';
  if(id==='fridge'){
    const menu=$('fridge-prepared-select');
    menu.replaceChildren();
    const meals=preparedKitchenMeals(game.kitchen);
    for(const meal of meals){
      const option=document.createElement('option');
      option.value=meal.recipeId;
      const note=meal.recipeId.startsWith('cook.')
        ?(meal.quality==='mixed'?'разное качество':
          KITCHEN_QUALITIES[meal.quality]?.label):null;
      option.textContent=meal.label+(note?' · '+note:'')+
        ' · '+meal.portions+' порц.';
      menu.append(option);
    }
    if(!meals.length){
      const empty=document.createElement('option');
      empty.value='';empty.textContent='Готовой еды пока нет';
      menu.append(empty);
    }
    $('fridge-lunch-button').disabled=!meals.length;
    renderKitchenRestock();
    renderReadyPurchase();
  }
  $('cooking-recipe-field').hidden=!['cook','fridge'].includes(id);
  if(id==='cook'||id==='fridge'){
    const select=$('cooking-recipe-select');
    const level=currentSkillLevel(contextActor().skills,HOBBY_SKILLS,COOKING_SKILL_ID);
    for(const option of select.options){
      const recipe=kitchenRecipe(option.value);
      option.disabled=!recipe||!canCookRecipe(game.kitchen,recipe.id,level);
      option.textContent=recipe?recipe.label+(level<recipe.minLevel
        ?' · 🔒 уровень '+recipe.minLevel
        :!option.disabled?' · '+recipe.portions+' порц.':' · нужны продукты или место'):'Неизвестный рецепт';
    }
    if(select.selectedOptions[0]?.disabled)
      select.value=[...select.options].find(o=>!o.disabled)?.value||'';
    renderCookRecipeQuote();
  }
  $('music-style-field').hidden=id!=='music';
  $('reading-content-field').hidden=id!=='hobby';
  $('painting-theme-field').hidden=id!=='paint';
  $('painting-mode-field').hidden=id!=='paint';
  if(id==='paint'){
    tryEnableArtMarket();
    const menu=$('painting-theme-select');menu.replaceChildren();
    for(const contentId of PAINT_CONTENT_IDS){
      const theme=PAINT_SUBJECTS[contentId],allowed=canPaintContent(
        contextActor().skills,HOBBY_SKILLS,contentId);
      const option=document.createElement('option');option.value=contentId;
      option.disabled=!allowed;
      option.textContent=theme.label+(allowed?' · доступно':
        ' · 🔒 уровень '+theme.minLevel);
      menu.append(option);
    }
    menu.value=PAINT_CONTENT_IDS[0];
    $('painting-mode-select').value='practice';
  }
  if(id==='hobby'){$('reading-content-select').value=READING_CONTENT_ID;updateReadingContentChoice();}
  $('music-dance-button').hidden=id!=='music';
  $('mirror-speech-button').hidden=id!=='mirror';
  $('shower-sing-button').hidden=id!=='shower';
  $('tv-talk-button').hidden=id!=='tv';
  $('fridge-lunch-button').hidden=id!=='fridge';
  $('fridge-cook-button').hidden=id!=='fridge';
  const lampLabel=id==='lamp'
    ?(lampIsOn(game?.world,selectedFurnitureInstanceId)?'Выключить торшер':'Включить торшер')
    :ACTIONS[id].label;
  $('action-button').disabled=id==='wash'&&!(game.kitchen?.dirtyDishes>0);
  $('action-button').innerHTML=id==='wash'
    ?'Помыть до '+Math.min(3,game.kitchen?.dirtyDishes||0)+' тарелок <span>↗</span>'
    :`${lampLabel} <span>↗</span>`;
  if(id==='paint')renderArtMode();
  if(id==='fridge')renderFridgeR2();
}
$('dish-alert').addEventListener('click',()=>{
  if(dialogueNeedsDecision(game))return;
  const sink=game.world.furniture.instances.find(item=>
    item.prefabId==='sink'&&item.location==='home');
  if(!sink){toast('Для мытья посуды нужна кухонная мойка');return;}
  select('wash',sink.instanceId);
});
/** No purchase at cook completion. This quote describes already-paid pantry
 * quantities and the quality bonus earned through real cooking practice. */
function renderCookRecipeQuote(){
  const node=$('cook-recipe-quote'),id=$('cooking-recipe-select').value;
  const quote=quoteCookingRecipe(id);
  if(!quote){node.textContent='Нет доступного рецепта';return;}
  const level=currentSkillLevel(contextActor().skills,HOBBY_SKILLS,COOKING_SKILL_ID);
  const quality=cookingQuality(level);
  node.textContent='Расход при завершении: '+
    quote.items.map(item=>item.label+' ×'+item.quantity).join(', ')+
    ' · Эквивалент купленных продуктов: '+quote.creditsEquivalent+' кр. за партию ('+
    quote.perServing+' кр./порция) · Качество «'+quality.label+'»: +'+
    Math.round((quality.hungerMultiplier-1)*100)+'% сытости'+
    (quote.items.some(item=>item.id==='herbs')?' · травы из своего сада':'')+
    ' · При готовке второй раз кредиты не списываются.';
}
$('cooking-recipe-select').addEventListener('change',renderCookRecipeQuote);
// LOT-C3b fridge groceries are voluntary and separately confirmed.
function renderKitchenRestock(){
  if(selected!=='fridge')return;
  const menu=$('fridge-staple-select');
  for(const option of menu.options){
    const qty=game.kitchen?.pantry?.[option.value]??0;
    option.textContent=KITCHEN_RESTOCK_LABELS[option.value]+' · '+qty+'/30';
  }
  const quote=quoteKitchenRestock(game,menu.value);
  const button=$('fridge-buy-button');
  button.disabled=!quote.ok;
  const labels={
    'pantry-full':'Нет места для +5 продуктов',
    'insufficient-credits':'Недостаточно кредитов',
    'missing-fridge':'Холодильник недоступен'
  };
  button.textContent=quote.ok?'🛒 Купить +'+quote.units+' · '+quote.price+' кр.':
    (labels[quote.reason]||'Покупка недоступна');
}
$('fridge-staple-select').addEventListener('change',renderKitchenRestock);
$('fridge-buy-button').addEventListener('click',()=>{
  if(selected!=='fridge')return;
  const itemId=$('fridge-staple-select').value;
  const quote=quoteKitchenRestock(game,itemId);
  if(!quote.ok){renderKitchenRestock();toast('Покупка недоступна');return;}
  if(!window.confirm('Купить «'+quote.label+'» · +'+quote.units+' за '+quote.price+' кредитов?'))return;
  const transaction=executeLocalEconomy(activeHudResident(),{type:'restock',itemId});
  if(!transaction.ok){renderKitchenRestock();if(transaction.reason!=='uncertain-write')toast('Покупка не подтверждена');return;}
  updateFamilyBalance();select('fridge');
  $('fridge-staple-select').value=itemId;renderKitchenRestock();
  toast('Куплено: '+quote.label+' +'+quote.units+' · −'+quote.price+' кредитов');
});
// Ready meals use the same fridge inventory and the existing physical dining.
function renderReadyPurchase(){
  if(selected!=='fridge')return;
  const menu=$('fridge-ready-select'),old=menu.value;
  menu.replaceChildren();
  for(const id of READY_MEAL_IDS){
    const meal=readyMeal(id),row=document.createElement('option');
    row.value=id;row.textContent=meal.label+' · '+meal.fridgePrice+' кр.';
    menu.append(row);
  }
  if(READY_MEAL_IDS.includes(old))menu.value=old;
  const quote=quoteReadyMeal(game,menu.value,'fridge');
  const labels={'storage-full':'Холодильник заполнен (12)',
    'insufficient-credits':'Недостаточно кредитов',
    'missing-fridge':'Холодильник недоступен'};
  const button=$('fridge-ready-buy-button');
  button.disabled=!quote.ok;
  button.textContent=quote.ok?'🥡 Купить порцию · '+quote.price+' кр.':
    (labels[quote.reason]||'Покупка недоступна');
}
$('fridge-ready-select').addEventListener('change',renderReadyPurchase);
$('fridge-ready-buy-button').addEventListener('click',()=>{
  if(selected!=='fridge')return;
  const id=$('fridge-ready-select').value,q=quoteReadyMeal(game,id,'fridge');
  if(!q.ok){renderReadyPurchase();toast('Покупка недоступна');return;}
  if(!window.confirm('Купить порцию «'+q.meal.label+'» за '+q.price+
    ' кредитов?'))return;
  const result=buyReadyMeal(id,'fridge',activeHudResident());
  if(!result.ok){renderReadyPurchase();toast(result.reason==='save-failed'?
    'Не удалось сохранить покупку · списания нет':'Баланс или запас изменились');return;}
  select('fridge');
  $('fridge-ready-select').value=id;renderReadyPurchase();
  toast('🥡 Куплено: '+q.meal.label+' · −'+q.price+' кр. Порция в холодильнике');
});
const markers=new Map();
function updateMarkerSelection(button){
  button.classList.toggle('active',button.dataset.actionId===selected&&
    (!selectedFurnitureInstanceId||button.dataset.instanceId===selectedFurnitureInstanceId));
}
function syncFurnitureMarkers(targets){
  const wanted=new Set(targets.map(t=>t.instanceId));
  for(const [key,button] of markers)if(!wanted.has(key)){
    button.remove();markers.delete(key);
  }
  for(const target of targets){
    if(markers.has(target.instanceId))continue;
    const el=document.createElement('button');el.type='button';el.className='hotspot';
    el.dataset.instanceId=target.instanceId;el.dataset.actionId=target.actionId;
    const icon=document.createElement('span');icon.className='item-symbol';
    icon.textContent=META[target.actionId].icon;
    const title=document.createElement('span');title.textContent=target.title;
    el.append(icon,title);el.hidden=true;
    el.addEventListener('click',()=>{
      const current=game.world.furniture.instances.find(i=>i.instanceId===el.dataset.instanceId&&i.location==='home');
      if(current&&FURNITURE_CATALOG[current.prefabId]?.actionId===el.dataset.actionId)
        select(el.dataset.actionId,current.instanceId);
    });
    $('hotspots').append(el);markers.set(target.instanceId,el);updateMarkerSelection(el);
  }
}
// Persist only the optional display preference, never the game/save schema.
// Default is a clean room; projecting the 3D object still enables a canvas tap.
const ITEM_LABELS_PREF='lifesim.ui.itemLabels.v1';
let itemLabelsVisible=false;
try{itemLabelsVisible=localStorage.getItem(ITEM_LABELS_PREF)==='visible';}
catch{/* In-memory default works in Safari private mode. */}
function updateItemLabels(){
  $('hotspots').hidden=!itemLabelsVisible;
  const button=$('item-labels-btn');
  button.setAttribute('aria-pressed',String(itemLabelsVisible));
  button.setAttribute('aria-label',itemLabelsVisible
    ?'Скрыть подписи предметов':'Показать подписи предметов');
}
$('item-labels-btn').addEventListener('click',()=>{
  itemLabelsVisible=!itemLabelsVisible;
  try{localStorage.setItem(ITEM_LABELS_PREF,itemLabelsVisible?'visible':'hidden');}
  catch{/* UI preference is optional; never interrupt gameplay. */}
  updateItemLabels();
});
updateItemLabels();
$('close-action').addEventListener('click', () => select(null));
$('mirror-speech-button').addEventListener('click',()=>{
  if(selected!=='mirror')return;
  if(scheduleCommand({type:'object',actionId:'mirror',mirrorPractice:true,
    ...(selectedFurnitureInstanceId?{targetInstanceId:selectedFurnitureInstanceId}:{})}))
    select(null);
});
$('shower-sing-button').addEventListener('click',()=>{
  if(selected!=='shower')return;
  if(!musicMutedByPlayer&&(!musicAudio.status().enabled||!musicAudio.status().running))
    void musicAudio.enable().then(()=>refreshMusicAudioButton());
  if(scheduleCommand({type:'object',actionId:'shower',showerSinging:true,
    ...(selectedFurnitureInstanceId?{targetInstanceId:selectedFurnitureInstanceId}:{})}))select(null);
});
$('tv-talk-button').addEventListener('click',()=>{
  if(selected!=='tv')return;
  if(scheduleCommand({type:'object',actionId:'tv',tvTalk:true,
    ...(selectedFurnitureInstanceId?{targetInstanceId:selectedFurnitureInstanceId}:{})}))
    select(null);
});
function renderArtMode(){
  if(selected!=='paint')return;
  const menu=$('painting-mode-select'),theme=$('painting-theme-select');
  menu.hidden=!game.artMarket;
  if(!game.artMarket){
    $('painting-mode-note').textContent='Рынок включится после завершения или удаления прежних заданий живописи.';
    return;
  }
  const mode=menu.value;
  if(mode==='commission')theme.value=PAINT_CONTENT_IDS[0];
  theme.disabled=mode==='commission';
  const q=artAdmissionQuote(game,activeHudResident(),mode,theme.value);
  $('painting-mode-note').textContent=q.ok?(mode==='practice'?'Без расходов · навык и досуг, без товара':
    mode==='commission'?'Материалы '+q.price+' кр. · заказ на выбранную тему · выплата после сдачи':
    'Материалы '+q.price+' кр. · цена продажи зависит от спроса') :artReason(q.reason);
  $('action-button').disabled=!q.ok;
  $('action-button').textContent=mode==='practice'?'Практиковаться':mode==='commission'?'Взять заказ':'Написать картину';
}
$('painting-mode-select').addEventListener('change',renderArtMode);
$('painting-theme-select').addEventListener('change',renderArtMode);
$('action-button').addEventListener('click', () => {
  if (!selected) return;
  if(selected==='paint'&&!canPaintContent(contextActor().skills,HOBBY_SKILLS,
    $('painting-theme-select').value)){
    toast('Тема картины ещё не открыта · практикуй живопись');return;
  }
  const artMode=selected==='paint'&&game.artMarket?$('painting-mode-select').value:null;
  const artQuote=artMode?artAdmissionQuote(game,activeHudResident(),artMode,$('painting-theme-select').value):null;
  if(artQuote&&!artQuote.ok){toast(artReason(artQuote.reason));renderArtMode();return;}
  const command=selected==='hobby'
    ?{type:'activity',activityId:READING_ACTIVITY_ID,
      contentId:canReadHobbyContent(contextActor().skills,$('reading-content-select').value)
        ?$('reading-content-select').value:READING_CONTENT_ID,
      ...(selectedFurnitureInstanceId?{targetInstanceId:selectedFurnitureInstanceId}:{})}
    :selected==='music'
      ?{type:'activity',activityId:MUSIC_ACTIVITY_ID,
        contentId:MUSIC_CONTENT_IDS.includes($('music-style-select').value)
          ?$('music-style-select').value:MUSIC_CONTENT_IDS[0],
        ...(selectedFurnitureInstanceId?{targetInstanceId:selectedFurnitureInstanceId}:{})}
      :selected==='paint'
        ?{type:'activity',activityId:PAINT_ACTIVITY_ID,
          contentId:PAINT_CONTENT_IDS.includes($('painting-theme-select').value)
            ?$('painting-theme-select').value:PAINT_CONTENT_IDS[0],
          ...(artQuote?{paintMode:artMode,paintExpectedPrice:artQuote.price}:{}),
          ...(selectedFurnitureInstanceId?{targetInstanceId:selectedFurnitureInstanceId}:{})}
      :selected==='cook'
        ?{type:'object',actionId:'cook',recipeId:$('cooking-recipe-select').value,
          ...(selectedFurnitureInstanceId?{targetInstanceId:selectedFurnitureInstanceId}:{})}
        :{type:'object',actionId:selected,
          ...(selectedFurnitureInstanceId?{targetInstanceId:selectedFurnitureInstanceId}:{})};
  // A tap on the explicit "Listen to music" action is itself an iOS user
  // gesture: unlock audio HERE rather than requiring an unrelated View menu.
  // Never re-enable after the player has deliberately selected Mute.
  if(selected==='music'&&!musicMutedByPlayer&&
    (!musicAudio.status().enabled||!musicAudio.status().running)){
    void musicAudio.enable().then(ok=>{
      refreshMusicAudioButton();
      if(!ok)toast('Звук Safari недоступен. Действие выполняется без аудио.');
    });
  }
  if (scheduleCommand(command)) {
    select(null);
  }
});
// F4G.2: fridge pop-up lists the actual stored recipe and remaining portions.
$('fridge-lunch-button').addEventListener('click',()=>{
  if(selected!=='fridge')return;
  const recipeId=$('fridge-prepared-select').value;
  if(!hasKitchenServing(game.kitchen,recipeId)){
    toast('Сначала приготовь блюдо');return;
  }
  if(scheduleCommand({type:'object',actionId:'dining',autoTable:true,recipeId}))select(null);
});
// The fridge can start a full recipe too: walk fridge → prep → selected real stove.
$('fridge-cook-button').addEventListener('click',()=>{
  if(selected!=='fridge')return;
  const resident=contextActor(),recipeId=$('cooking-recipe-select').value;
  const stove=game.world.furniture.instances
    .filter(item=>item.prefabId==='stove'&&item.location==='home'&&
      furnitureAvailable(game,'cook',activeHudResident(),item.instanceId)&&
      chooseKitchenPlan(game.world,resident.position,item.instanceId))
    .sort((a,b)=>Math.hypot(a.x-resident.position.x,a.z-resident.position.z)-
      Math.hypot(b.x-resident.position.x,b.z-resident.position.z)||
      a.instanceId.localeCompare(b.instanceId))[0];
  if(!stove){toast('Для готовки купи плиту и рабочую поверхность');return;}
  if(scheduleCommand({type:'object',actionId:'cook',recipeId,
    targetInstanceId:stove.instanceId}))select(null);
});
// Dance is an independent activity queued against the same physical stereo.
// This click also provides the genuine Safari gesture for Web Audio unlock.
$('music-dance-button').addEventListener('click',()=>{
  if(selected!=='music')return;
  const command={type:'activity',activityId:MUSIC_DANCE_ACTIVITY_ID,
    contentId:MUSIC_CONTENT_IDS.includes($('music-style-select').value)
      ?$('music-style-select').value:MUSIC_CONTENT_IDS[0],
    ...(selectedFurnitureInstanceId?{targetInstanceId:selectedFurnitureInstanceId}:{})};
  if(!musicMutedByPlayer&&
    (!musicAudio.status().enabled||!musicAudio.status().running)){
    void musicAudio.enable().then(ok=>{
      refreshMusicAudioButton();
      if(!ok)toast('Звук Safari недоступен. Танец выполняется без аудио.');
    });
  }
  if(scheduleCommand(command))select(null);
});
// Legacy buttons remain hidden for old UI references; queue rather than interrupt.
for(const kind of Object.keys(SOCIAL_ACTIONS))
  $(kind+'-btn').addEventListener('click',()=>queuedSocial(kind));
// One interaction anchor serves categories and their second-level options.
// Position within the usable area: avoid topbar, mini-plan and bottom needs.
function placeSocialPopover(panel){
  if(!socialAnchor||panel.hidden||panel.classList.contains('dialogue-required')){
    panel.classList.remove('context-popover');
    return;
  }
  panel.classList.add('context-popover');
  const frame=document.querySelector('.app-shell').getBoundingClientRect();
  const topInset=Math.max(70,Math.ceil(
    $('calendar-anchor-toggle').getBoundingClientRect().bottom-frame.top)+10);
  // Like the ground context, reserve the entire HUD band including bottom navigation.
  const bottomInset=Math.max(0,Math.ceil(frame.bottom-
    $('dashboard').getBoundingClientRect().top))+12;
  const pos=contextualPlacement({
    anchorX:socialAnchor.x,anchorY:socialAnchor.y,
    viewportWidth:frame.width,viewportHeight:frame.height,
    panelWidth:panel.offsetWidth||340,
    panelHeight:Math.max(panel.offsetHeight,panel.scrollHeight+2)||280,
    topInset,bottomInset,edge:12
  });
  panel.style.setProperty('--context-x',pos.x+'px');
  panel.style.setProperty('--context-y',pos.y+'px');
  // The content may grow after placement (selected resident, translated text,
  // wrapping or late font load). Cap the actual remaining band, not the whole
  // available region measured from its top.
  const remaining=Math.max(0,Math.floor(frame.height-bottomInset-pos.y));
  panel.style.setProperty('--context-max-height',Math.min(pos.maxHeight,remaining)+'px');
}
function relayoutSocialPanels(){
  for(const id of ['social-context','social-menu-panel','shared-panel',
    'conversation-panel','branch-panel'])placeSocialPopover($(id));
}
let socialLayoutFrame=0;
const scheduleSocialPosition=()=>{
  if(socialLayoutFrame)return;
  socialLayoutFrame=requestAnimationFrame(()=>{socialLayoutFrame=0;relayoutSocialPanels();});
};
window.addEventListener('resize',scheduleSocialPosition);
// HUD and panel content can resize without a viewport resize.
if(typeof ResizeObserver==='function'){
  const observer=new ResizeObserver(()=>{if(socialAnchor)scheduleSocialPosition();});
  for(const id of ['dashboard','social-context','social-menu-panel','shared-panel','conversation-panel','branch-panel'])observer.observe($(id));
}
function renderSocialContext(){
  const open=socialContextVisible&&!socialMenuCategory&&!conversationTopicPicker&&
    !sharedPicker&&!branchPicker&&!dialogueNeedsDecision(game);
  $('social-context').hidden=!open;
  if(open){placeSocialPopover($('social-context'));scheduleSocialPosition();}
  else $('social-context').classList.remove('context-popover');
}
function closeSocialContext(){
  socialContextVisible=false;
  socialAnchor=null;
  closeSocialPickers();
  renderSocialContext();
}
function openSocialContext(pos){
  if(independentRuntime()){openRelationshipCard();return;}
  if(dialogueNeedsDecision(game))return;
  setHomeOpen(false);closeInsightPanel();queueVisible=false;renderQueuePanel(true);
  select(null);closeMindPanel();closeSocialPickers();setViewOpen(false);
  const rect=canvas.getBoundingClientRect();
  socialAnchor=pos?{x:pos.x-rect.left,y:pos.y-rect.top}:null;
  socialContextVisible=true;
  renderSocialContext();
}
$('social-context-close').addEventListener('click',closeSocialContext);
function closeSocialPickers(){
  conversationTopicPicker=false;
  sharedPicker=false;
  branchPicker=false;
  socialMenuCategory=null;
  renderConversationPanel();renderSharedPanel();renderBranchPanel();renderSocialMenu();
  renderSocialContext();
}
let relationshipPeer=null,relationshipOwner=null,relationshipDisplayKey='';
function openRelationshipCard(targetId=null){
 if(dialogueNeedsDecision(game)||buildMode||furnishMode||outdoorMode)return;
 closeSocialPickers();select(null);closeMindPanel();setHomeOpen(false);closeInsightPanel();
 if(typeof targetId==='string'&&targetId!==activeHudResident()){relationshipOwner=activeHudResident();relationshipPeer=targetId;}
 socialMenuCategory='relationships';relationshipDisplayKey='';
 renderSocialMenu(true);renderSocialContext();
}
$('relationship-card-btn').addEventListener('click',openRelationshipCard);
$('mind-relationship-card-btn').addEventListener('click',()=>{if(mindInspectResident!==activeHudResident()){toast('Для управления отношениями выбери этого жителя');return;}openRelationshipCard();});
function renderRelationshipCard(force=false){
 const panel=$('social-menu-panel'),host=$('social-menu-options'),id=activeHudResident();
 const peers=(game.population||independentRuntime()?addressedSocialPeers(game,id):HOUSEHOLD_IDS.filter(x=>x!==id).map(x=>({id:x}))).map(x=>({...x,name:residentDisplayName(game,x.id)||getActorName(x.id)}));
 if(relationshipOwner!==id){relationshipOwner=id;relationshipPeer=null;}
 if(!peers.some(x=>x.id===relationshipPeer))relationshipPeer=peers[0]?.id||null;
 const target=relationshipPeer,legacy=!independentRuntime()&&HOUSEHOLD_IDS.includes(id)&&HOUSEHOLD_IDS.includes(target);
 const branchChoices=target?(legacy?availableSocialActions(game.socialGraph,id,target,game.minutes):addressedBranchChoices(game,id,target)):[];
 const choices=branchChoices.map(x=>legacy&&x.id==='romance.intimacy'&&!intimacyBedPlan(game,id)?{...x,enabled:false,reason:'Нужна свободная двуспальная кровать'}:x);
 const view=target?relationshipPanelModel(game.socialGraph,id,target,game.minutes,choices):null;
 const prefs=target?romancePreferenceSummary(game.socialGraph,id,target):null;
 const blocked=!target||residentUnavailableForHome(game,id)||residentUnavailableForHome(game,target)||buildMode||furnishMode||outdoorMode;
 const gifts=inventoryFor(game,id);
 const stations=Object.fromEntries(['books','music','tv'].map(k=>[k,game.world.furniture.instances.filter(item=>resolveActionFurniture(game.world,k==='books'?'hobby':k,item.instanceId)).map(item=>item.instanceId)]));
 const sportsReady=target&&sportsConversationReady(game,id,target);
 const family=target?familyPairFacts(game,id,target):null;
 const key=JSON.stringify([id,peers.map(p=>[p.id,p.name]),target,view,prefs,blocked,gifts,stations,sportsReady,family]);
 panel.hidden=false;panel.dataset.socialCategory='relationships';
 $('social-menu-title').textContent='Отношения';
 $('social-menu-subtitle').textContent=(residentDisplayName(game,id)||getActorName(id))+' · выбери человека';
 if(!force&&key===relationshipDisplayKey)return;
 if(!force&&(host.contains(document.activeElement)&&document.activeElement?.tagName==='SELECT'||host.querySelector('[data-ux05-confirm]')))return;
 relationshipDisplayKey=key;
 const scroll=panel.scrollTop,opened=new Set([...host.querySelectorAll('details[open]')].map(d=>d.dataset.ls07Group));host.replaceChildren();
 const picker=document.createElement('select');picker.className='cas-peer-select ls07-peer';picker.setAttribute('aria-label','С кем отношения');
 for(const p of peers){const o=document.createElement('option');o.value=p.id;o.textContent=p.name;picker.append(o);}
 if(target)picker.value=target;
 picker.addEventListener('change',()=>{relationshipPeer=picker.value;relationshipDisplayKey='';renderRelationshipCard(true);panel.scrollTop=0;});
 host.append(picker);
 if(!view){const p=document.createElement('p');p.textContent='Пока нет других жителей для общения';host.append(p);return;}
 const note=(text,parent=host)=>{const p=document.createElement('p');p.className='ls07-note';p.textContent=text;parent.append(p);return p;};
 const heading=(text,parent=host)=>{const h=document.createElement('h3');h.textContent=text;parent.append(h);return h;};
 const card=document.createElement('div');card.className='ls07-pair-card';
 heading('Дружба · '+view.friendship.label,card);
 const tone={forming:'Привычный стиль общения ещё складывается',supportive:'Поддерживающее общение',playful:'Дружеский юмор',strained:'После разногласий нужно время',distant:'Держат дистанцию'};
 note(tone[view.friendship.tone],card);
 if(view.trust){heading('Доверие · '+view.trust.label,card);if(view.trust.reason)note(view.trust.reason,card);}
 const romance={dating:'Встречаются',engaged:'Помолвлены',married:'Супруги',former:'Бывшие партнёры',none:'Нет отношений'};
 heading('Романтика · '+romance[view.romance.status],card);
 if(view.romance.status==='none'&&view.romance.ownInterest==='interested')note('Есть собственная симпатия; ответ неизвестен',card);
 if(view.romance.climate.label)note(view.romance.climate.label,card);
 if(view.romance.depth)note(view.romance.depth,card);
 heading('Репутация',card);
 if(!view.reputation.length)note('Пока мало известно о поступках',card);
 for(const item of view.reputation){const source=item.selfDisclosed?'Рассказал(а) о себе':item.direct?'Личное впечатление':'Слышал от '+(residentDisplayName(game,item.source)||'знакомого');note(source+' · '+item.text+' · '+readableTime(item.at).day,card);}
 if(view.episodes.length){heading('Общие события',card);for(const e of view.episodes)note(e.label+' · '+readableTime(e.at).day,card);}
 if(family?.plans.length||family?.traditions.length){
  heading('Общие планы и традиции',card);
  const planLabels={proposed:'ждёт согласия',agreed:'согласован',running:'идёт'},traditionLabels={forming:'зарождается',active:'сложилась',dormant:'давно не повторялась'};
  for(const p of family.plans)note(FAMILY_ACTIVITIES[p.activity]+' · '+planLabels[p.status]+' · '+readableTime(p.start).day,card);
  for(const t of family.traditions)note(FAMILY_ACTIVITIES[t.activity]+' · '+traditionLabels[t.status],card);
  note('Изменить планы можно в телефоне → Семья.',card);
 }
 host.append(card);
 if(blocked)note('Сейчас личное общение недоступно: участник отсутствует или открыт режим строительства.');
 const queue=(request)=>{
   if(dialogueNeedsDecision(game)||activeHudResident()!==id||relationshipPeer!==target||buildMode||furnishMode||outdoorMode||residentUnavailableForHome(game,id)||residentUnavailableForHome(game,target))return false;
   if(request.type==='branch'){
     const live=legacy?availableSocialActions(game.socialGraph,id,target,game.minutes):addressedBranchChoices(game,id,target);
     if(!live.some(x=>x.id===request.actionId&&x.enabled))return false;
   }
   if(request.type==='conversation'&&request.topicId==='sports'&&!sportsConversationReady(game,id,target))return false;
   if(request.type==='branch'&&request.actionId==='romance.intimacy'&&!intimacyBedPlan(game,id,target))return false;
   if(request.type==='shared'&&request.mode==='leisure'&&request.choiceId==='music'&&!musicMutedByPlayer&&(!musicAudio.status().enabled||!musicAudio.status().running))
     void musicAudio.enable().then(()=>refreshMusicAudioButton());
   if(legacy)return scheduleCommand({targetId:target,...request},id);
   let result=request.type==='conversation'?queueLocalConversation(id,target,request.topicId):request.type==='shared'?queueLocalShared(id,target,request.mode,request.choiceId,request.targetInstanceId):queueLocalSocial(id,target,request.actionId);
   if(result){save(true);closeSocialPickers();renderCasDetails(true);renderQueuePanel(true);toast('Действие добавлено в очередь');}
   return Boolean(result);
 };
 const add=(label,request,parent=host,disabled=false)=>{
   const button=conversationButton(label,()=>{
     host.querySelector('[data-ux05-confirm]')?.remove();
     const box=document.createElement('div');box.className='social-confirm';box.dataset.ux05Confirm='true';
     note((residentDisplayName(game,id)||getActorName(id))+' → '+(residentDisplayName(game,target)||getActorName(target))+' · '+label,box);
     box.append(conversationButton('В очередь',oncePerButton(()=>{const ok=queue(request);if(!ok){box.remove();toast('Действие сейчас недоступно');renderRelationshipCard(true);}return ok;})),conversationButton('Отмена',()=>{box.remove();renderRelationshipCard(true);},true));
     button.after(box);box.scrollIntoView({block:'nearest',inline:'nearest'});
   });button.disabled=blocked||disabled;parent.append(button);
 };
 if(view.suggestions.length){heading('Подходящие сейчас действия');for(const s of view.suggestions){
   const action=view.actions.find(x=>x.id===s.actionId),topic=CONVERSATION_TOPICS[s.topic];
   if(action||topic)add(s.reason+' · '+(action?.label||topic.label),action?{type:'branch',actionId:action.id}:{type:'conversation',topicId:s.topic});
 }}
 const group=(label)=>{const d=document.createElement('details');d.dataset.ls07Group=label;d.open=opened.has(label);const sum=document.createElement('summary');sum.className='conversation-option';sum.textContent=label;d.append(sum);const body=document.createElement('div');body.className='conversation-options';d.append(body);host.append(d);return body;};
 const communication=group('Личные границы и договорённости');
 if(view.communication){
   note(view.communication.ownSpace?'Я попросил(а) личное пространство':'Я не озвучивал(а) просьбу о личном пространстве',communication);
   note(view.communication.peerSpace?'Собеседник попросил личное пространство':'Нет озвученной просьбы собеседника; это не согласие на любые действия',communication);
   note(view.communication.agreement?'Действует взаимная договорённость давать друг другу пространство':'Взаимной договорённости пока нет',communication);
 }
 for(const action of view.actions.filter(x=>x.id.startsWith('boundary.')||x.id.startsWith('expectation.'))){if(action.enabled)add(action.label,{type:'branch',actionId:action.id},communication);}
 note('Просьба и договорённость меняются через общение; ответ на предложение не гарантирован.',communication);
 const talk=group('Беседа');add('Поговорить',{type:'social',actionId:'talk'},talk);
 for(const [topicId,t] of Object.entries(CONVERSATION_TOPICS))add(t.label,{type:'conversation',topicId},talk,topicId==='sports'&&!sportsReady);
 for(const [category,label] of [['acquaintance','Знакомство'],['friendship','Дружба'],['romance','Романтика'],['conflict','Разногласия']]){
   const actions=view.actions.filter(x=>x.category===category&&!x.id.startsWith('boundary.')&&!x.id.startsWith('expectation.'));if(!actions.length)continue;
   const body=group(label);
   for(const action of actions){if(action.enabled)add(action.label,{type:'branch',actionId:action.id},body);else note(action.label+' · '+action.reason,body);}
   if(category==='conflict')add('Поспорить',{type:'social',actionId:'argue'},body);
   if(category==='romance'&&prefs)note('Личные настройки не означают согласие собеседника или взаимную договорённость.',body);
   if(category==='romance'&&prefs)for(const [kind,label,values] of [['boundary','Романтическое общение',['open','closed']],['touchBoundary','Прикосновения',['open','closed']],['exclusivity','Моё ожидание верности',['exclusive','open']]]){
     const control=document.createElement('select');control.className='cas-peer-select';control.setAttribute('aria-label',label);
     for(const value of values){const o=document.createElement('option');o.value=value;o.textContent=label+' · '+({open:kind==='exclusivity'?'открытые ожидания':'открыто',closed:'закрыто',exclusive:'исключительность'}[value]);control.append(o);}
     control.value=prefs[kind];control.addEventListener('change',()=>{if(activeHudResident()===id&&relationshipPeer===target&&!dialogueNeedsDecision(game)&&!buildMode&&!furnishMode&&!outdoorMode&&setRomancePreference(game.socialGraph,id,target,kind,control.value))save(true);renderRelationshipCard(true);});body.append(control);
   }
 }
 const shared=group('Вместе');
 for(const item of gifts)add('Подарить: '+GIFT_CATALOG[item.type].label,{type:'shared',mode:'gift',choiceId:item.id},shared);
 add(LEISURE_CATALOG.games.label,{type:'shared',mode:'leisure',choiceId:'games'},shared);
 for(const choiceId of ['books','music','tv']){
   if(!stations[choiceId].length)note(LEISURE_CATALOG[choiceId].label+' · нужен подходящий предмет',shared);
   for(const targetInstanceId of stations[choiceId])add(LEISURE_CATALOG[choiceId].label+(stations[choiceId].length>1?' · '+targetInstanceId:''),{type:'shared',mode:'leisure',choiceId,targetInstanceId},shared);
 }
 const discoveries=group('Что известно о собеседнике');
 for(const item of [...view.known,...view.cues])note(item.text,discoveries);
 if(!view.known.length&&!view.cues.length)note('Пока нет наблюдений',discoveries);
 panel.scrollTop=scroll;scheduleSocialPosition();
}
function showSocialCategory(category){
  // A multi-turn conversation requires the player's next answer, but opening
  // it is opt-in. Its button becomes "Продолжить беседу" while active.
  if(category==='conversation'&&activeConversationAction(game)){
    closeSocialPickers();
    conversationTopicPicker=true;
    select(null);closeMindPanel();
    renderConversationPanel();renderSocialContext();
    return;
  }
  const peer=game.selectedSim==='alex'?'mira':'alex';
  const status=relationSummary(game.socialGraph,game.selectedSim,peer);
  if(category==='friendship'&&status.friendship==='none'){
    toast('Дружеские действия пока недоступны');return;
  }
  closeSocialPickers();
  if(category==='shared'){
    sharedPicker=true;select(null);closeMindPanel();renderSharedPanel();renderSocialContext();return;
  }
  socialMenuCategory=category;
  select(null);closeMindPanel();
  renderConversationPanel();renderSharedPanel();renderSocialMenu();renderSocialContext();
}
for(const [id,category] of [
  ['conversation-btn','conversation'],['humor-btn','humor'],
  ['friendship-btn','friendship'],['romance-btn','romance'],
  ['conflict-btn','conflict'],['shared-btn','shared']
])$(id).addEventListener('click',()=>showSocialCategory(category));
$('social-menu-close').addEventListener('click',()=>{
  socialMenuCategory=null;renderSocialMenu();renderConversationPanel();renderSharedPanel();renderSocialContext();
});
// Close buttons dismiss only presentation. They must NEVER cancel a running
// task; the deliberate "Прервать текущее действие" control lives in the queue.
$('conversation-close').addEventListener('click',()=>{
  if(dialogueNeedsDecision(game))return; // Mandatory decisions have no close path.
  conversationTopicPicker=false;renderConversationPanel();
});
$('shared-close').addEventListener('click',()=>{
  sharedPicker=false;renderSharedPanel();
});
$('branch-close').addEventListener('click',()=>{
  branchPicker=false;renderBranchPanel();
});
// An unobtrusive seven-tap gesture reveals the full technical graph.
$('relationship-branch').addEventListener('click',()=>{
  const now=Date.now();
  if(now-debugTapAt>3500)debugTapCount=0;
  debugTapAt=now;
  if(++debugTapCount>=7){
    debugTapCount=0;
    closeSocialPickers();
    branchPicker=true;renderBranchPanel();
  }
});
if(new URLSearchParams(window.location.search).get('debug')==='relations')
  branchPicker=true;
function renderSocialMenu(force=true){
  const category=socialMenuCategory;
  if(category==='relationships'||independentRuntime()&&category){renderRelationshipCard(force);return;}
  if(independentRuntime()&&!category){$('social-menu-panel').hidden=true;return;}
  relationshipDisplayKey='';
  const targetId=game.selectedSim==='alex'?'mira':'alex';
  const status=relationSummary(game.socialGraph,game.selectedSim,targetId);
  const rev=game.socialGraph?.pairs?.[JSON.stringify([game.selectedSim,targetId].sort())]?.revision||0;
  // A clock bucket used to rebuild all romance buttons every 30 game minutes.
  // On touch devices that can destroy a button between touchstart and click,
  // including the newly presented confirmation. Refresh only when a real
  // eligibility condition changes (cooldown, day limit, relationship, etc.).
  const romanceChoices=category==='romance'
    ?availableSocialActions(game.socialGraph,game.selectedSim,targetId,game.minutes)
      .filter(action=>action.category==='romance'):null;
  const key=JSON.stringify([category,game.selectedSim,status.friendship,status.rivalry,rev,
    romanceChoices?.map(action=>[action.id,action.enabled,action.reason])||null]);
  if(!force&&key===socialMenuDisplayKey)return;
  const panel=$('social-menu-panel');
  const sameCategory=panel.dataset.socialCategory===category;
  const previousScroll=panel.scrollTop;
  socialMenuDisplayKey=key;
  panel.hidden=!category;
  panel.dataset.socialCategory=category||'';
  if(!category){panel.classList.remove('context-popover');return;}
  scheduleSocialPosition();
  const titles={conversation:'Беседа',humor:'Юмор',friendship:'Дружба',
    romance:'Романтика',conflict:'Конфликт'};
  $('social-menu-title').textContent=titles[category]||'Общение';
  $('social-menu-subtitle').textContent=getActorName(game.selectedSim)+' → '+getActorName(targetId)+' · выбери действие, затем подтверди очередь';
  const options=$('social-menu-options');options.replaceChildren();
  const add=(label,request,host=options)=>{
    const initiator=game.selectedSim;
    const choice=conversationButton(label,()=>{
      options.querySelector('[data-ux05-confirm]')?.remove();
      const box=document.createElement('div');box.className='social-confirm';
      box.dataset.ux05Confirm='true';
      const explanation=document.createElement('p');
      explanation.textContent=getActorName(initiator)+' → '+getActorName(targetId)+
        ' · '+label+'. Действие начнётся из личной очереди.';
      const agree=conversationButton('В очередь · '+label,oncePerButton(()=>{
        if(dialogueNeedsDecision(game)||game.selectedSim!==initiator)return false;
        return scheduleCommand({targetId,...request},initiator);
      }));
      const cancel=conversationButton('Отмена',()=>box.remove(),true);
      box.append(explanation,agree,cancel);
      // Place confirmation immediately after the tapped choice. The romance
      // list can be many screens tall; appending at its end hid all feedback.
      choice.after(box);
      box.scrollIntoView({block:'nearest',inline:'nearest'});
      agree.focus({preventScroll:true});
    });
    host.append(choice);
  };
  const addTopic=(id,host=options)=>{
    const topic=CONVERSATION_TOPICS[id];
    if(topic)add(topic.label,{type:'conversation',topicId:id},host);
  };
  const addBranch=id=>{
    const found=availableSocialActions(game.socialGraph,game.selectedSim,targetId,game.minutes)
      .find(a=>a.id===id);
    if(found?.enabled)add(found.label,{type:'branch',actionId:id});
    else if(found){const note=document.createElement('p');note.className='social-unavailable';
      note.textContent=found.label+' · недоступно: '+(found.reason||'не выполнены условия');
      options.append(note);}
  };
  if(category==='conversation'){
    add('Поговорить',{type:'social',actionId:'talk'});
    addBranch('acquaint.introduce');
    addBranch('acquaint.chat');
    for(const id of ['daily','hobbies','plans','support'])addTopic(id);
    for(const [label,ids] of [
      ['Жизнь и цели',['career','dreams','money','memories']],
      ['Люди и взгляды',['family','relationships','philosophy','gossip']]
    ]){
      const group=document.createElement('details');
      const summary=document.createElement('summary');summary.className='conversation-option';
      summary.textContent=label;group.append(summary);
      const choices=document.createElement('div');choices.className='conversation-options';
      for(const id of ids)addTopic(id,choices);
      group.append(choices);options.append(group);
    }
    appendAddressedTopicPicker(options,game.selectedSim,addressedSocialPeers(game,game.selectedSim).filter(p=>!HOUSEHOLD_IDS.includes(p.id)));
  }else if(category==='humor'){
    addTopic('humor');
    addBranch('friend.tease');
  }else if(category==='friendship'){
    addBranch('friend.tease');
    addBranch('friend.confide');
  }else if(category==='romance'){
    // R3 settings belong only to the active resident. No automatic
    // acceptance or synthetic interaction is issued from this menu.
    const chosen=game.selectedSim;
    const prefs=romancePreferenceSummary(game.socialGraph,chosen,targetId);
    if(prefs){
      const heading=document.createElement('p');
      heading.className='shared-progress-text';
      heading.textContent='Личные границы '+getActorName(chosen)+
        ' · только для выбранного жителя';
      options.append(heading);
      for(const [kind,label,values] of [
        ['boundary','Романтическое общение',['open','closed']],
        ['touchBoundary','Прикосновения',['open','closed']],
        ['exclusivity','Ожидание верности',['exclusive','open']]
      ]){
        const value=prefs[kind];
        const detail=kind==='exclusivity'
          ?value==='exclusive'?'ожидает исключительности':'допускает флирт без обязательств'
          :value==='closed'?'пока не готов(а)':'открыт(а)';
        const next=values.find(v=>v!==value);
        options.append(conversationButton(label+': '+detail+' · изменить',()=>{
          if(dialogueNeedsDecision(game))return;
          if(setRomancePreference(game.socialGraph,chosen,targetId,kind,next)){
            save(true);renderSocialMenu(true);
            toast('Границы '+getActorName(chosen)+' обновлены');
          }
        }));
      }
      if(prefs.jealousy>0){
        const note=document.createElement('p');
        note.className='shared-progress-text';
        note.textContent='Переживает из-за замеченного нарушения договорённостей. '+
          'Откровенный разговор поможет восстановить доверие.';
        options.append(note);
      }
    }
    const romanceActions=romanceChoices
      .map(action=>action.id==='romance.intimacy'&&!intimacyBedPlan(game,game.selectedSim)
        ?{...action,enabled:false,reason:'Нужна свободная двуспальная кровать'}:action);
    for(const action of romanceActions){
      if(action.enabled)add(action.label,{type:'branch',actionId:action.id});
      else{const note=document.createElement('p');note.className='social-unavailable';
        note.textContent=action.label+' · недоступно: '+(action.reason||'не выполнены условия');
        options.append(note);}
    }
    if(!romanceActions.some(action=>action.enabled)){
      const hint=document.createElement('p');
      hint.className='shared-progress-text';
      hint.textContent=romanceActions[0]?.reason||'Для романтики пока не время';
      $('social-menu-options').append(hint);
    }
  }else if(category==='conflict'){
    add('Поспорить',{type:'social',actionId:'argue'});
    addTopic('conflict');
    addBranch('rival.taunt');
    addBranch('rival.truce');
  }
  const addressedCategory={conversation:'acquaintance',humor:'friendship',friendship:'friendship',romance:'romance',conflict:'conflict'}[category];
  if(addressedCategory)appendAddressedBranchPicker(options,game.selectedSim,addressedSocialPeers(game,game.selectedSim).filter(p=>!HOUSEHOLD_IDS.includes(p.id)),null,addressedCategory);
  // Preference updates should not throw the player's place in a long list.
  if(sameCategory)panel.scrollTop=previousScroll;
}
const activeTaskLabel=id=>labelActiveTask(game,id);
// A single, read-only status area opens the EXISTING full queue. It never
// dispatches/removes commands and never mutates serialized simulation state.
function waitingForPartner(id){
  const task=pendingActions(game.actionQueues,id)[0];
  return task?.partnerWait?.since!=null?'Ждёт · '+residentDisplayName(game,task.targetId):null;
}
function renderPlanPeek(){
  const residentId=activeHudResident();
  const actor=getActor(game,residentId);
  let active=activeTaskLabel(residentId);
  const workView=workPresenceView(residentWorkPhase(game,residentId),residentWorkStatus(game,residentId)?.label);
  const social=game.socialAction;
  const involved=social&&(social.initiator===residentId||social.partner===residentId);
  const phase=involved?social.phase:actor.action?.phase;
  if(active&&phase==='walking')active='Идёт · '+active;
  else if(active&&phase==='using'&&!involved&&actor.action&&actor.action.id!=='swim'){
    const duration=getActivityDefinition(HOBBY_ACTIVITIES,actor.action.activityId)?.timeBudget.targetMinutes??actionDuration(actor.action);
    if(Number.isFinite(duration)&&duration>0)
      active+=' · '+Math.min(100,Math.round(100*(actor.action.elapsed||0)/duration))+'%';
  }
  const plan=planPreview({
    residentName:residentDisplayName(game,residentId),
    activeLabel:workView.statusOverride||active||waitingForPartner(residentId),
    pending:pendingActions(game.actionQueues,residentId),
    taskName:task=>taskLabel({...task,residentId}),
    paused:game.paused,
    needsReply:dialogueNeedsDecision(game),
    idleLabel:workView.idleLabel||(!game.autonomy.enabled?'Ждёт указаний':actor.event||'Свободное время')
  });
  if(r91Hud)r91Hud.renderPlan({id:residentId,name:residentDisplayName(game,residentId),heading:plan.heading,
    pending:pendingActions(game.actionQueues,residentId).map(task=>({seq:task.seq,label:taskLabel({...task,residentId})})),
    blocked:blockedActions(game.actionQueues,residentId).map(task=>task.seq)});
  const key=JSON.stringify([residentId,plan.heading,plan.upcoming,plan.more,queueVisible]);
  if(key===planPeekKey)return;
  planPeekKey=key;
  $('status-text').textContent=plan.heading;
  $('plan-label').textContent=planButtonLabel(pendingActions(game.actionQueues,residentId).length);
  $('plan-resident').textContent='Выбран: '+residentDisplayName(game,residentId);
  const list=$('plan-upcoming');list.replaceChildren();
  for(const item of plan.upcoming){
    const chip=document.createElement('span');chip.className='plan-chip';
    const index=document.createElement('span');index.className='plan-chip-index';
    index.textContent=item.index+'.';
    const icon=document.createElement('span');icon.className='plan-chip-icon';
    icon.textContent=planTaskIcon(item.type);
    const label=document.createElement('span');label.className='plan-chip-label';
    label.textContent=item.label;
    chip.append(index,icon,label);list.append(chip);
  }
  if(plan.more){
    const more=document.createElement('span');more.className='plan-more';
    more.textContent='+'+plan.more;
    list.append(more);
  }
  list.hidden=plan.upcoming.length===0;
  const button=$('plan-peek');
  button.setAttribute('aria-expanded',String(queueVisible));
  button.setAttribute('aria-label',planButtonLabel(pendingActions(game.actionQueues,residentId).length)+' · '+plan.accessible);
}
$('plan-peek').addEventListener('click',()=>{
  if(dialogueNeedsDecision(game))return;
  setHomeOpen(false);closeInsightPanel();setViewOpen(false);closeSocialContext();select(null);closeMindPanel();
  queueInspectResident=activeHudResident();
  queueVisible=!queueVisible;
  renderQueuePanel(true,true);
});
function renderPersonalAspiration(host,id){
  renderAspirationCard(host,game,id,(residentId,choice)=>{
    if(dialogueNeedsDecision(game)||!residentIdsForSimulation(game).includes(residentId))return;
    const old=game.lifeAspirations;
    if(old?.byResident?.[residentId]&&!window.confirm('Сменить жизненное стремление? Прогресс прежней цели не переносится.'))return;
    if(!chooseAspiration(game,residentId,choice))return;
    if(!save(true)){if(old)game.lifeAspirations=old;else delete game.lifeAspirations;}
    renderPersonalAspiration(host,residentId);
    renderQueuePanel(true);
  });
}
function renderPersonalTaskCards(host,id){
  renderRecurringTaskCards(host,game,id,(residentId,period,operation)=>{
    if(dialogueNeedsDecision(game)||!residentIdsForSimulation(game).includes(residentId))return;
    const old=game.recurringTasks;
    if(!changeRecurringTask(game,residentId,period,operation))return;
    if(!save(true))game.recurringTasks=old;
    renderPersonalTaskCards(host,residentId);
    // Keep focus inside the current plan; don't dispatch a world gesture.
    host.parentElement?.querySelector('summary')?.focus({preventScroll:true});
  });
}
function commitQueueCommand(command){
 if(careerApplicationWriting||queueEditWriting)return {ok:false,reason:'storage-busy'};
 let result;
 queueEditWriting=true;
 try{
  if(mobR4QA){
   result=independentStorageSession.editQueue(game,command);
   if(!result.ok)verifyIndependentStorage();
  }else{
   const edited=prepareQueueEdit(game.actionQueues,command,game.minutes);
   if(!edited.ok)return edited;
   result=writeGameCandidate({...game,actionQueues:edited.queues},queueEditWriteToken);
   if(result.ok){game.actionQueues=edited.queues;result={...result,task:edited.task};}
  }
 }catch{result={ok:false,reason:'unavailable'};}
 finally{queueEditWriting=false;}
 return result;
}
function executeOwnerQueueEdit(token){
 const reject=reason=>{
  if(reason!=='uncertain-write')toast(reason==='work-blocked'?'Общение недоступно: участник на работе или в дороге':
   reason==='queue-edit-rejected'?'Очередь заполнена. Убери ненужное задание.':
   reason==='quota'?'Недостаточно места для сохранения':
   reason==='stale-queue-command'?'План изменился. Выбери действие ещё раз.':'Не удалось подтвердить изменение плана',{record:false});
  renderQueuePanel(true);
  return {ok:false,reason};
 };
 if(careerApplicationWriting||queueEditWriting)return {ok:false,reason:'storage-busy'};
 const intent=queueGate.take(token);if(!intent.ok)return reject(intent.reason);
 const command=intent.command;
 if(command.type==='retry-blocked'){
  const task=blockedActions(game.actionQueues,command.residentId).find(x=>x.seq===command.seq);
  if(task&&socialCommandBlockedByWork(game,command.residentId,task))return reject('work-blocked');
 }
 const result=commitQueueCommand(command);
 if(!result.ok)return reject(result.reason);
 saveFailureNotified=false;
 // A successful candidate-first write already persisted the current biography.
 const nextKeys=new Set(biographyFactKeys(game));
 const added=[...nextKeys].filter(k=>!savedBiographyKeys.has(k));savedBiographyKeys=nextKeys;
 if(added.length)toast('Биография · '+BIOGRAPHY_DEFINITIONS[added[0].split(':').at(-1)]+(added.length>1?' и ещё '+(added.length-1):''));
 return result;
}
function executeOrdinaryStop(gate,token,surface){
 const refresh=()=>{renderQueuePanel(true);if(surface==='profile')renderCasDetails(true);};
 const reject=reason=>{
  if(reason!=='uncertain-write')toast(reason==='quota'?'Недостаточно места для сохранения':
    reason==='stale-or-unsupported-stop'?'Действие изменилось. Выбери его ещё раз.':'Не удалось подтвердить отмену',{record:false});
  refresh();return false;
 };
 // Share the existing exclusive owner-command writer with queue edits.
 if(careerApplicationWriting||queueEditWriting)return false;
 const intent=gate.take(token);if(!intent.ok)return reject(intent.reason);
 const {residentId:id,action}=intent;
 let result;queueEditWriting=true;
 try{
  if(mobR4QA){
   result=independentStorageSession.stopOrdinaryPersonalAction(game,id,action);
   if(!result.ok)verifyIndependentStorage();
  }else{
   result=commitV1OrdinaryPersonalStop(game,id,action,next=>writeGameCandidate(next,queueEditWriteToken),fenceUncertainV1Write);
  }
 }catch{result={ok:false,reason:'unavailable'};}
 finally{queueEditWriting=false;}
 if(!result.ok)return reject(result.reason);
 saveFailureNotified=false;
 const nextKeys=new Set(biographyFactKeys(game));
 savedBiographyKeys=nextKeys;
 refresh();
 const releasing=getActor(game,id)?.action===action&&['dresser','wardrobe'].includes(action.id);
 toast(releasing?'Закрываем мебель и отпускаем ручку':'Текущее действие остановлено по твоей команде',{record:false});
 if(surface==='queue'){
  $('queue-feedback').textContent=residentDisplayName(game,id)+(releasing?': закрываем мебель и отпускаем ручку':': текущее действие остановлено');
  $('queue-'+id)?.focus({preventScroll:true});
 }else $('cas-details-close')?.focus({preventScroll:true});
 return true;
}
function executeLocalSpecialStop(owner,expected,surface,button){
 const refresh=()=>{renderQueuePanel(true);if(surface==='profile')renderCasDetails(true);};
 const current=stopContext(surface),mapping=legacyOwnerTopology.mapping;
 const intent=current.ready&&button.isConnected?localSpecialStopKind(owner,game,mapping,expected):null;
 if(!intent||intent.residentId!==current.residentId){refresh();return false;}
 let result;
 try{
  if(mobR4QA){
   result=independentStorageSession.stopLocalSpecialAction(game,owner,mapping,expected);
   if(!result.ok)verifyIndependentStorage();
  }else result=commitV1LocalSpecialStop(owner,game,mapping,expected,next=>writeGameCandidate(next),fenceUncertainV1Write);
 }catch{result={ok:false,reason:'unavailable'};}
 refresh();
 if(!result.ok){
  if(result.reason!=='uncertain-write')toast(result.reason==='quota'?'Недостаточно места для сохранения':'Не удалось подтвердить отмену',{record:false});
  return false;
 }
 saveFailureNotified=false;savedBiographyKeys=new Set(biographyFactKeys(game));
 toast('Текущее действие остановлено по твоей команде',{record:false});
 if(surface==='queue'){
  $('queue-feedback').textContent=residentDisplayName(game,intent.residentId)+': текущее действие остановлено';
  $('queue-'+intent.residentId)?.focus({preventScroll:true});
 }else $('cas-details-close')?.focus({preventScroll:true});
 return true;
}
function executePlayerPoolStop(intent,surface,button){
 const refresh=()=>{renderQueuePanel(true);if(surface==='profile')renderCasDetails(true);};
 const reject=reason=>{
  if(reason!=='uncertain-write')toast(reason==='quota'?'Недостаточно места для сохранения':
    reason==='stale-or-unsupported-pool-stop'?'Плавание изменилось. Выбери действие ещё раз.':'Не удалось подтвердить отмену плавания',{record:false});
  refresh();return false;
 };
 const context=stopContext(surface);
 const command=intent?.({...context,ready:context.ready&&button.isConnected});
 if(!command?.ok)return reject(command?.reason||'stale-or-unsupported-pool-stop');
 const {residentId:id,action}=command;
 let result;
 try{
  if(mobR4QA){
   result=independentStorageSession.stopPlayerPoolAction(game,id,action);
   if(!result.ok)verifyIndependentStorage();
  }else result=commitV1PlayerPoolStop(game,id,action,next=>writeGameCandidate(next),fenceUncertainV1Write);
 }catch{result={ok:false,reason:'unavailable'};}
 if(!result.ok)return reject(result.reason);
 saveFailureNotified=false;savedBiographyKeys=new Set(biographyFactKeys(game));
 const message=getActor(game,id).action?.id==='swim'?'Запрошен безопасный выход из бассейна':'Плавание отменено до входа';
 refresh();toast(message,{record:false});
 if(surface==='queue'){
  $('queue-feedback').textContent=residentDisplayName(game,id)+': '+message;
  $('queue-'+id)?.focus({preventScroll:true});
 }else if(surface==='profile')$('cas-details-close')?.focus({preventScroll:true});
 return true;
}
function renderQueuePanel(force=true,ownerReadRequested=false){
  renderPlanPeek();
  const residentId=queueViewerResident(activeHudResident(),queueInspectResident,residentIdsForSimulation(game));
  const pending=pendingActions(game.actionQueues,residentId);
  const blocked=blockedActions(game.actionQueues,residentId);
  const active=activeTaskLabel(residentId);
  const headWait=inspectQueueWait(residentId);
  const actor=getActor(game,residentId);
  const social=game.additionalSocial&&[game.additionalSocial.initiator,game.additionalSocial.partner].includes(residentId)?game.additionalSocial:game.socialAction;
  const socialInvolved=social&&(social.initiator===residentId||social.partner===residentId);
  const phase=socialInvolved?social.phase:actor.action?.phase;
  const key=JSON.stringify([queueVisible,residentId,activeHudResident(),canWriteGameSave(),queueMutationRevision(game.actionQueues,residentId),pending,blocked,active,headWait,
    actor.event,game.paused,residentIdsForSimulation(game).map(id=>[id,pendingActions(game.actionQueues,id).length]),
    game.socialAction?.phase,
    getActor(game,residentId).action?.phase,
    (game.socialAction?.eveningStage||game.socialAction?.eveningSofa)&&
      game.socialAction.phase==='using'
      ?Math.floor(game.socialAction.elapsed/3):null]);
  $('queue-toggle').textContent=planButtonLabel(pendingActions(game.actionQueues,activeHudResident()).length)+
    (blockedActions(game.actionQueues,activeHudResident()).length?' · ⚠':'');
  if(queueVisible){
    // Anchor above the measured HUD, including the extra resident row.
    const hud=$('dashboard').getBoundingClientRect();
    const panel=$('queue-panel'),shell=document.querySelector('.app-shell').getBoundingClientRect();
    const bottom=Math.max(8,Math.ceil(shell.bottom-hud.top+8));
    panel.style.bottom=bottom+'px';
    panel.style.maxHeight='min(44dvh, 360px, '+Math.max(100,Math.floor(hud.top-shell.top-76))+'px)';
    renderPersonalTaskCards($('queue-recurring-cards'),residentId);
  }
  if(!force&&!ownerReadRequested&&key===queueDisplayKey)return;
  queueStopGate.clear();
  queueGate.clear();
  queueDisplayKey=key;
  $('queue-panel').hidden=!queueVisible;
  $('queue-toggle').setAttribute('aria-expanded',String(queueVisible));
  $('plan-peek').setAttribute('aria-expanded',String(queueVisible));
  if(!queueVisible)return;
  $('queue-title').textContent='План · '+residentDisplayName(game,residentId)+
    (blocked.length?' · отложено: '+blocked.length:'');
  const tabs=document.querySelector('.queue-resident-tabs'),ids=residentIdsForSimulation(game);
  for(const button of [...tabs.querySelectorAll('button')])if(!ids.includes(button.id.slice(6)))button.remove();
  for(const id of ids){
    let button=$('queue-'+id);
    if(!button){button=document.createElement('button');button.type='button';button.id='queue-'+id;button.addEventListener('click',()=>{if(dialogueNeedsDecision(game))return;queueInspectResident=id;renderQueuePanel(true,true);button.focus({preventScroll:true});});tabs.append(button);}
    button.textContent=residentDisplayName(game,id)+' · '+pendingActions(game.actionQueues,id).length;
    button.setAttribute('aria-pressed',String(id===residentId));
  }
  // Native queue remains the authority for commands. On explicit view events
  // consume the detached observation only for this existing display note.
  let noteHud=activeHudResident(),noteQueue=residentId,readFailure=false;
  if(ownerReadRequested&&!ownerReadControl){
    const observed=ownerReader.read(),v=observed.ok?observed.view:null;
    const matches=!!v&&v.hudId===noteHud&&v.queueActorId===noteQueue;
    if(matches){noteHud=v.hudId;noteQueue=v.queueActorId;}
    else readFailure=true;
    if(ownerReadQA){
      ownerReadRequestCount++;
      ownerReadLast=Object.freeze({ok:matches,reason:matches?null:observed.ok?'native-view-mismatch':observed.reason,
       hudId:matches?v.hudId:null,queueActorId:matches?v.queueActorId:null});
    }
  }
  $('queue-person-note').textContent=(noteQueue===noteHud
    ?'Сейчас управляешь: '+residentDisplayName(game,noteHud)+'.'
    :'Просмотр плана '+residentDisplayName(game,noteQueue)+'. Сейчас управляешь: '+
       residentDisplayName(game,noteHud)+'. Просмотр не переключает управление.')+
    (readFailure?' · Не удалось подтвердить данные владельца плана.':'');
  const activeEl=$('queue-active');activeEl.replaceChildren();
  const actionState=visibleActionPhase(active,phase,{paused:game.paused});
  activeEl.dataset.state=actionState.code;
  const label=document.createElement('div');
  label.textContent='Сейчас: '+actionState.text;
  activeEl.append(label);
  if(!active){
    const last=verifiedLastEvent(actor.event);
    if(last){
      const event=document.createElement('small');
      event.className='queue-item-status';event.dataset.state=last.code;
      event.textContent=last.text;activeEl.append(event);
    }
  }
  if(pending.length&&headWait){
    const wait=document.createElement('div');wait.className='shared-progress-text';
    wait.textContent=waitingForPartner(residentId)||'Первое задание ожидает: '+headWait+'. Задание сохранено. Можно исправить причину или убрать его кнопкой ниже.';
    activeEl.append(wait);
  }
  const evening=game.socialAction?.branchAction?.id==='romance.evening'&&
    (game.socialAction?.eveningStage||game.socialAction?.eveningSofa);
  if(evening&&active){
    const atSofa=Boolean(game.socialAction.eveningSofa);
    const detail=document.createElement('div');
    detail.className='shared-progress-text';
    detail.textContent=game.socialAction.phase==='walking'
      ?'Оба жителя идут к '+(atSofa?'дивану':'столику')+' · ждём встречи'
      :game.socialAction.branchAction.eveningConsent===true
        ?'Вечер '+(atSofa?'на диване':'у столика')+' · '+Math.round(Math.min(1,
          game.socialAction.elapsed/30)*100)+'%':'Приглашение не принято';
    activeEl.append(detail);
  }
  if(active){
    const stop=document.createElement('button');stop.type='button';
    stop.textContent='Прервать текущее действие';
    stop.setAttribute('aria-label','Прервать текущее действие: '+active);
    const renderedRoot=game,renderedAction=actor.action,renderedSocial=socialInvolved?social:null;
    const ordinary=!renderedSocial&&ordinaryPersonalStopKind(renderedAction);
    const stopToken=ordinary?queueStopGate.issue():null;
    const poolStop=!renderedSocial&&renderedAction?.id==='swim';
    const poolIntent=poolStop?createPlayerPoolStopIntent(stopContext('queue')):null;
    const specialOwner=!ordinary&&!poolStop?localCommandOwner(residentId):null;
    const specialTarget=renderedSocial||renderedAction;
    if(poolStop&&!poolIntent||!ordinary&&!poolStop&&!localSpecialStopKind(specialOwner,game,legacyOwnerTopology.mapping,specialTarget))stop.disabled=true;
    stop.addEventListener('click',()=>{
      // A detached old special-action callback must never fall through and
      // cancel a newly running ordinary action or a different resident.
      const current=stopContext('queue');
      if(!stop.isConnected||!current.ready||current.root!==renderedRoot||current.actor!==actor||
         current.residentId!==residentId||actor.action!==renderedAction||
         (renderedSocial&&renderedSocial!==game.additionalSocial&&renderedSocial!==game.socialAction))return;
      if(ordinary){
        if(!window.confirm(interruptionQuestion(residentDisplayName(game,residentId),active)))return;
        executeOrdinaryStop(queueStopGate,stopToken,'queue');return;
      }
      if(poolStop){
        if(!window.confirm(interruptionQuestion(residentDisplayName(game,residentId),active)))return;
        executePlayerPoolStop(poolIntent,'queue',stop);return;
      }
      if(!window.confirm(interruptionQuestion(residentDisplayName(game,residentId),active,{shared:Boolean(renderedSocial)})))return;
      executeLocalSpecialStop(specialOwner,specialTarget,'queue',stop);
    });
    activeEl.append(stop);
  }
  const list=$('queue-items');list.replaceChildren();
  for(const [index,task] of pending.entries()){
    const li=document.createElement('li');
    const name=document.createElement('span');name.className='queue-item-text';
    const title=document.createElement('strong');
    title.textContent=taskLabel({...task,residentId});
    const state=document.createElement('small');state.className='queue-item-status';
    state.dataset.state=headWait&&index===0?'waiting':'queued';
    state.textContent=queuedActionStatus(index+1,index===0?headWait:null);
    name.append(title,state);li.dataset.state=state.dataset.state;
    const remove=document.createElement('button');
    remove.type='button';remove.textContent='Убрать';
    remove.setAttribute('aria-label','Удалить из очереди: '+taskLabel({...task,residentId}));
    const removeToken=queueGate.issue('remove-pending',task);
    remove.addEventListener('click',()=>{
      if(executeOwnerQueueEdit(removeToken).ok){
        $('queue-feedback').textContent=residentDisplayName(game,residentId)+
          ': убрано будущее действие — '+taskLabel({...task,residentId});
        renderQueuePanel(true);
        $('queue-'+residentId).focus({preventScroll:true});
      }
    });
    li.append(name,remove);list.append(li);
  }
  for(const task of blocked){
    const li=document.createElement('li');li.dataset.state='blocked';
    const name=document.createElement('span');name.className='queue-item-text';
    const title=document.createElement('strong');
    title.textContent=taskLabel({...task,residentId});
    const state=document.createElement('small');
    state.className='queue-item-status';state.dataset.state='blocked';
    state.textContent='Отложено · '+blockedActionMessage(task.blockedReason);
    name.append(title,state);
    const retry=document.createElement('button');retry.type='button';
    retry.textContent='Повторить';
    retry.setAttribute('aria-label','Вернуть в очередь: '+taskLabel({...task,residentId}));
    const retryToken=queueGate.issue('retry-blocked',task);
    retry.addEventListener('click',()=>{
      const result=executeOwnerQueueEdit(retryToken);
      if(!result.ok)return;
      $('queue-feedback').textContent='Задание возвращено в конец плана: '+
        taskLabel({...result.task,residentId});
      renderQueuePanel(true);
    });
    const remove=document.createElement('button');remove.type='button';
    remove.textContent='Убрать';
    remove.setAttribute('aria-label','Удалить отложенное: '+taskLabel({...task,residentId}));
    const removeToken=queueGate.issue('remove-blocked',task);
    remove.addEventListener('click',()=>{
      if(executeOwnerQueueEdit(removeToken).ok){
        $('queue-feedback').textContent='Отложенное задание удалено по твоей команде';
        renderQueuePanel(true);
      }
    });
    li.append(name,retry,remove);list.append(li);
  }
  $('queue-empty').hidden=pending.length>0||blocked.length>0;
}
$('queue-toggle').addEventListener('click',()=>{
  if(dialogueNeedsDecision(game))return;
  closeInsightPanel();setViewOpen(false);closeSocialContext();select(null);closeMindPanel();
  queueInspectResident=activeHudResident();
  queueVisible=!queueVisible;renderQueuePanel(true,true);
});
for(const id of HOUSEHOLD_IDS)$('queue-'+id).addEventListener('click',()=>{
  if(dialogueNeedsDecision(game))return;
  queueInspectResident=id;
  renderQueuePanel(true,true);
  $('queue-'+id).focus({preventScroll:true});
});
$('queue-close').addEventListener('click',()=>{
  queueVisible=false;renderQueuePanel();
});
function renderBranchPanel(force=true){
  const s=game.socialAction,active=s?.branchAction;
  const target=game.selectedSim==='alex'?'mira':'alex';
  const status=relationSummary(game.socialGraph,game.selectedSim,target);
  const pairKey=JSON.stringify([game.selectedSim,target].sort());
  const revision=game.socialGraph?.pairs?.[pairKey]?.revision||0;
  const key=JSON.stringify([branchPicker,game.selectedSim,s?.phase,active,game.paused,revision]);
  if(!force&&key===branchDisplayKey)return;
  branchDisplayKey=key;
  // This panel is a hidden diagnostic explorer, not a mandatory action modal.
  // A normal social interaction must never open it automatically.
  const open=branchPicker;
  $('branch-panel').hidden=!open;
  if(open)scheduleSocialPosition();
  if(!open)return;
  const opts=$('branch-options');opts.replaceChildren();
  $('branch-title').textContent=status.label;
  $('branch-subtitle').textContent=active
    ?game.paused?'Пауза — взаимодействие остановлено':
      s.phase==='walking'?'Жители идут друг к другу':'Общаются — действие завершится по игровому времени'
    :'ОТЛАДКА · хороших событий: '+status.positive+
      ', конфликтов: '+status.negative+', общих дней: '+status.days;
  if(active){
    const p=document.createElement('p');p.className='shared-progress-text';
    p.textContent=BRANCH_ACTIONS[active.id]?.label||'Социальное действие';
    opts.append(p);return;
  }
  const debug=document.createElement('p');debug.className='shared-progress-text';
  const a=getPerspective(game,game.selectedSim),b=getPerspective(game,target);
  debug.textContent='Направления · '+selectedName()+': '+Math.round(a.friendship)+' / '+
    Math.round(a.trust)+' / '+Math.round(a.tension)+'; '+getActorName(target)+': '+
    Math.round(b.friendship)+' / '+Math.round(b.trust)+' / '+Math.round(b.tension);
  opts.append(debug);
  const hints=document.createElement('p');hints.className='shared-progress-text';
  hints.textContent='Дружба: 3 события за 2 дня, взаимная дружба ≥65, доверие ≥50. Враги: ≥2 конфликта.';
  opts.append(hints);
  for(const action of availableSocialActions(game.socialGraph,game.selectedSim,target,game.minutes)){
    const button=conversationButton(action.label+(action.enabled?'':' · '+action.reason),()=>{
      if(queuedSocial('branch',{actionId:action.id})){
        branchPicker=false;renderBranchPanel();
      }
    });
    button.disabled=!action.enabled||Boolean(game.socialAction);
    opts.append(button);
  }
}
/** Browser-safe, stable controls: rerender only on a transition, never on a frame. */
function renderSharedPanel(force=true){
  const action=game.socialAction,session=action?.shared;
  const key=JSON.stringify([sharedPicker,socialMenuCategory,game.selectedSim,game.paused,action?.phase,session]);
  if(!force&&key===sharedDisplayKey)return;
  sharedDisplayKey=key;
  // The shared activity is displayed in the optional queue UI, not a popup.
  const open=sharedPicker;
  $('shared-panel').hidden=!open||Boolean(socialMenuCategory);
  if(open&&!socialMenuCategory)scheduleSocialPosition();
  if(!open)return;
  const options=$('shared-options');options.replaceChildren();
  const own=getActorName(session?action.initiator:game.selectedSim);
  const peer=getActorName(session?action.partner:
    game.selectedSim==='alex'?'mira':'alex');
  $('shared-subtitle').textContent=session
    ?game.paused?'На паузе — время не идёт':
      action.phase==='walking'?own+' идёт к '+peer:
      'Занимаются вместе · действие завершится по игровому времени'
    :'Выбери подарок или занятие для '+peer;
  if(session){
    const item=session.mode==='gift'
      ?inventoryFor(game,action.initiator).find(x=>x.id===session.choiceId)
      :null;
    const label=session.mode==='gift'?GIFT_CATALOG[item?.type]?.label||'Подарок':
      LEISURE_CATALOG[session.choiceId]?.label||'Досуг';
    $('shared-title').textContent=label;
    const progress=sharedDuration(session);
    const status=document.createElement('p');
    status.className='shared-progress-text';
    status.textContent=action.phase==='walking'?'Сначала нужно встретиться':
      'Продолжительность: '+progress+' игровых минут. Остановить можно в очереди.';
    options.append(status);
    // The current joint activity stays active; the player can still plan
    // another gift or leisure action from the same panel.
    if(!sharedPicker)return;
  }
  $('shared-title').textContent=session?'Запланировать следующее':'Подарки и досуг';
  const inventory=inventoryFor(game,game.selectedSim);
  const gifts=document.createElement('h3');gifts.textContent='Подарить из инвентаря ('+inventory.length+')';
  options.append(gifts);
  if(!inventory.length){
    const empty=document.createElement('p');empty.className='shared-progress-text';
    empty.textContent='Пока нет вещей для подарка';options.append(empty);
  }
  for(const item of inventory){
    const def=GIFT_CATALOG[item.type];
    options.append(conversationButton(def.symbol+' Подарить: '+def.label,()=>{
      if(queuedSocial('shared',{mode:'gift',choiceId:item.id})){
        sharedPicker=false;renderSharedPanel();
      }
    }));
    if(item.type==='book'){
      const shelf=game.world.furniture.instances.find(candidate=>
        resolveActionFurniture(game.world,'hobby',candidate.instanceId));
      const read=conversationButton('📖 Читать свою книгу · подарок сохраняется',()=>{
        if(shelf&&scheduleCommand({type:'activity',activityId:READING_ACTIVITY_ID,
          contentId:READING_CONTENT_ID,targetInstanceId:shelf.instanceId,
          inventoryItemId:item.id})){
          sharedPicker=false;renderSharedPanel();
        }
      },true);
      read.disabled=!shelf;options.append(read);
      if(!shelf){const hint=document.createElement('p');hint.className='shared-progress-text';
        hint.textContent='Для чтения своей книги сначала установи книжную полку';options.append(hint);}
    }
  }
  const activities=document.createElement('h3');activities.textContent='Провести время вместе';
  options.append(activities);
  for(const [id,def] of Object.entries(LEISURE_CATALOG)){
    if(id==='tv'){
      // Keep a physical screen ID in the FIFO; the TV may later be moved,
      // sold or occupied, but the command must never silently change TVs.
      for(const item of game.world.furniture.instances.filter(i=>
        i.prefabId==='tv'&&i.location==='home')){
        options.append(conversationButton(def.symbol+' '+def.label+
          (item.instanceId==='home-tv-1'?' · Домашний ТВ':' · Купленный ТВ'),()=>{
          if(queuedSocial('shared',{mode:'leisure',choiceId:'tv',
            targetInstanceId:item.instanceId})){
            sharedPicker=false;renderSharedPanel();
          }
        }));
      }
      continue;
    }
    if(id==='books'||id==='music'){
      const stations=game.world.furniture.instances.filter(item=>
        resolveActionFurniture(game.world,id==='books'?'hobby':'music',item.instanceId));
      if(!stations.length){const hint=document.createElement('p');hint.className='shared-progress-text';
        hint.textContent=def.symbol+' '+def.label+' · нужен установленный '+
          (id==='books'?'книжный шкаф':'музыкальный центр');options.append(hint);}
      for(const item of stations){
        options.append(conversationButton(def.symbol+' '+def.label+
          (stations.length>1?' · '+item.instanceId:''),()=>{
          if(id==='music'&&!musicMutedByPlayer&&
            (!musicAudio.status().enabled||!musicAudio.status().running))
            void musicAudio.enable().then(()=>refreshMusicAudioButton());
          if(queuedSocial('shared',{mode:'leisure',choiceId:id,
            targetInstanceId:item.instanceId})){
            sharedPicker=false;renderSharedPanel();
          }
        }));
      }
      continue;
    }
    options.append(conversationButton(def.symbol+' '+def.label,()=>{
      if(queuedSocial('shared',{mode:'leisure',choiceId:id})){
        sharedPicker=false;renderSharedPanel();
      }
    }));
  }
  appendAddressedSharedPicker(options,game.selectedSim,addressedSocialPeers(game,game.selectedSim).filter(p=>!HOUSEHOLD_IDS.includes(p.id)));
}
function conversationButton(label,callback,secondary=false){
  const button=document.createElement('button');
  button.type='button';button.textContent=label;
  button.className=secondary?'conversation-option secondary':'conversation-option';
  button.addEventListener('click',dialogueNeedsDecision(game)?oncePerButton(callback):callback);
  return button;
}
// The mandatory UI is the ONLY interactive subtree while a reply is owed.
const requiredChoiceFocus=createRequiredChoiceFocus({
  root:document.querySelector('.app-shell'),
  panel:$('conversation-panel'),
  backdrop:$('dialogue-backdrop'),
  doc:document,
  restoreFallback:$('plan-peek')
});
/** End the conversation immediately; an empty one has no social rewards.
 * Confirmed prior lines are applied exactly once on explicit completion.
 */
function endPlayerConversation(){
  const outcome=applyDialogueDecision(game,root=>{
    const action=activeConversationAction(root);
    if(action===root.additionalSocial)return action.conversation.turns.length
      ?finishAddressedConversation(root):cancelAddressedSocial(root);
    return action?.conversation?.turns?.length?finishSocialConversation(root):cancelSocial(root);
  });
  if(!outcome)return false;
  conversationTopicPicker=false;
  save(true);
  renderConversationPanel();
  renderQueuePanel(true);
  toast(typeof outcome==='object'?outcome.label:'Разговор завершён');
  return true;
}
/** Only replace interactive DOM when the conversation actually changes.
 * Replacing buttons every game frame would swallow iPhone touch clicks.
 */
function renderConversationPanel(force=true){
  const s=activeConversationAction(game),session=s?.conversation;
  const required=dialogueNeedsDecision(game);
  $('conversation-btn').textContent=session?'Продолжить беседу':'Беседа';
  const panel=$('conversation-panel');
  const enteringRequired=required&&!panel.classList.contains('dialogue-required');
  if(enteringRequired){
    closeTour();
    // A required answer supersedes every optional popover without cancelling
    // its REAL underlying FIFO action or affecting manual pause state.
    setHomeOpen(false);setViewOpen(false);closeInsightPanel();
    socialContextVisible=false;socialAnchor=null;socialMenuCategory=null;
    sharedPicker=false;branchPicker=false;
    renderSocialContext();renderSocialMenu();renderSharedPanel();renderBranchPanel();
  }
  panel.classList.toggle('dialogue-required',required);
  $('conversation-close').hidden=required;
  $('conversation-kind').textContent=required?'ОБЯЗАТЕЛЬНЫЙ ВЫБОР · ВРЕМЯ ОСТАНОВЛЕНО':'ОБЫЧНАЯ БЕСЕДА';
  $('dialogue-backdrop').hidden=!required;
  if(required){
    panel.setAttribute('role','dialog');
    panel.setAttribute('aria-modal','true');
    panel.setAttribute('aria-labelledby','conversation-title');
    panel.setAttribute('aria-describedby','conversation-subtitle');
  }else {panel.removeAttribute('aria-modal');panel.removeAttribute('aria-describedby');}
  const key=JSON.stringify([conversationTopicPicker,required,socialMenuCategory,
    game.selectedSim,game.paused,s?.phase,session?.topic,session?.phase,session?.turns.length,session?.turns.at(-1)]);
  if(!force&&key===conversationDisplayKey)return;
  conversationDisplayKey=key;
  const open=conversationTopicPicker||required;
  const options=$('conversation-options');
  const formerFocusIndex=required
    ?Array.from(options.querySelectorAll('button')).indexOf(document.activeElement):-1;
  panel.hidden=!open||(!required&&Boolean(socialMenuCategory));
  if(open&&!required&&!socialMenuCategory)scheduleSocialPosition();
  requiredChoiceFocus.activate(required);
  if(!open)return;
  options.replaceChildren();
  const list=$('conversation-lines');
  list.replaceChildren();
  $('conversation-title').textContent=session
    ?CONVERSATION_TOPICS[session.topic].label:'Выбери тему';
  $('conversation-subtitle').textContent=required
    ?'⏸ '+(residentDisplayName(game,s.initiator)||getActorName(s.initiator))+' → '+(residentDisplayName(game,s.partner)||getActorName(s.partner)) +' · Игровое время остановлено. Выбери ответ или заверши разговор'
    :session
      ?(s.phase==='walking'?'Персонажи идут навстречу':
        game.paused?'Сними паузу, чтобы жители встретились':
        s.phase==='using'?'Разговор с '+getActorName(s.partner):'Подготовка беседы')
      :'Начни разговор с '+getActorName(game.selectedSim==='alex'?'mira':'alex');
  if(!session){
    for(const [label,ids] of [
      ['Повседневное',['daily','hobbies','humor','support','plans','conflict','sports']],
      ['Жизнь и цели',['career','dreams','money','memories']],
      ['Люди и взгляды',['family','relationships','philosophy','gossip']]
    ]){
      const group=document.createElement('details');
      const summary=document.createElement('summary');summary.className='conversation-option';summary.textContent=label;
      const items=document.createElement('div');items.className='conversation-options';
      for(const id of ids)items.append(conversationButton(CONVERSATION_TOPICS[id].label,()=>{
        if(queuedSocial('conversation',{topicId:id})){
          conversationTopicPicker=false;renderConversationPanel();
        }
      }));
      group.append(summary,items);options.append(group);
    }
    return;
  }
  const transcript=conversationTranscript(session);
  const appendTranscript=entries=>{for(const entry of entries){
    const li=document.createElement('li');
    li.textContent=(residentDisplayName(game,entry.speaker==='initiator'?s.initiator:s.partner)||getActorName(entry.speaker==='initiator'?s.initiator:s.partner))+
      ': '+entry.line;
    li.className=entry.speaker==='initiator'?'conversation-speaker':'conversation-reply';
    list.append(li);
  }};
  // Page the complete saved history; never grow the DOM with conversation length.
  const windowSize=25,lastStart=Math.max(0,transcript.length-windowSize);
  let shown=lastStart;
  appendTranscript(transcript.slice(shown,shown+windowSize));
  if(shown){
    let earlier,later;
    const showHistory=()=>{
      list.replaceChildren();appendTranscript(transcript.slice(shown,shown+windowSize));
      earlier.disabled=shown===0;later.disabled=shown===lastStart;
      list.scrollTop=shown===lastStart?list.scrollHeight:0;
    };
    earlier=conversationButton('Предыдущие реплики',()=>{
      shown=Math.max(0,shown-windowSize);showHistory();return false;
    },true);
    later=conversationButton('К последним репликам',()=>{
      shown=lastStart;showHistory();return false;
    },true);
    later.disabled=true;options.append(earlier,later);
  }
  list.scrollTop=list.scrollHeight;
  if(s.phase!=='using'){
    if(required)requiredChoiceFocus.focusChoice(enteringRequired?0:formerFocusIndex);
    return;
  }
  if(session.phase==='response'){
    const closure=conversationClosureReason(game);
    if(closure){$('conversation-subtitle').textContent=closure;}
    else options.append(conversationButton('Продолжить беседу',()=>{
        if(applyDialogueDecision(game,root=>nextSocialLine(root))){
          save(true);renderConversationPanel();
        }
      }));
  }else{
    const choices=conversationOptions(session,game);
    const group=document.createElement('div');group.className='conversation-options';
    options.append(group);
    let page=0;
    const showPage=()=>{
      group.replaceChildren();
      for(const choice of choices.slice(page*5,page*5+5)){
        const button=conversationButton(choice.label+(choice.locked?' · 🔒 '+choice.lockReason:''),()=>{
          if(choice.locked)return false;
          if(applyDialogueDecision(game,root=>chooseSocialLine(root,choice.id))){
            save(true);renderConversationPanel();
          }
        });
        button.disabled=choice.locked;group.append(button);
      }
      if(choices.length>5){
        const more=conversationButton(page?'Основные реплики':'Другие реплики',()=>{
          page=(page+1)%Math.ceil(choices.length/5);showPage();
          group.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
        },true);
        group.append(more);
      }
    };
    showPage();
  }
  if(session.turns.length){
    const topics=conversationTopicChoices(game);
    if(topics.length){
      const picker=document.createElement('details'),summary=document.createElement('summary');
      summary.className='conversation-option';summary.textContent='Сменить тему';
      const items=document.createElement('div');items.className='conversation-options';
      for(const id of topics)items.append(conversationButton(CONVERSATION_TOPICS[id].label,()=>{
        if(applyDialogueDecision(game,root=>switchConversationTopic(root,id))){save(true);renderConversationPanel();}
      }));
      picker.append(summary,items);options.append(picker);
    }
  }
  // Explicit completion records the actual turns; explicit cancellation never does.
  options.append(conversationButton('Завершить разговор',endPlayerConversation,true));
  if(session.turns.length)options.append(conversationButton('Прервать без результата',()=>{
    const canceled=applyDialogueDecision(game,root=>activeConversationAction(root)===root.additionalSocial
      ?cancelAddressedSocial(root):cancelSocial(root));
    if(!canceled)return false;
    conversationTopicPicker=false;save(true);renderConversationPanel();renderQueuePanel(true);
    toast('Разговор прерван');return true;
  },true));
  if(required)requiredChoiceFocus.focusChoice(enteringRequired?0:formerFocusIndex);
}
renderConversationPanel();
renderSharedPanel();
renderBranchPanel();
renderSocialMenu();
renderQueuePanel();
renderSocialContext();
const timeUI=createTimeUI({element:$,onPause:togglePause,onSpeed:toggleSpeed,onAutonomy:toggleAutonomy});
function renderPauseButton(){
  const blocked=world03MapPause||dialogueNeedsDecision(game);
  timeUI.renderPause({blocked,paused:game.paused,furnishMode,buildMode,outdoorMode});
}
function togglePause(){
  if(world03MapPause)return;
  if(dialogueNeedsDecision(game)||careerPhone.interviewNeedsDecision()||furnishMode)return;
  if(buildMode||outdoorMode)return;
  if(independentRuntime())setIndependentHouseholdControls(game,{paused:!game.paused});
  else game.paused = !game.paused;
  renderPauseButton();
  toast(game.paused ? 'Симуляция на паузе' : 'Время снова идёт');
  // The toast records a household notification. Persist AFTER that mutation,
  // so the paused snapshot includes both the pause and its journal receipt.
  if(game.paused)save(true);
}
function toggleSpeed(){
  if(world03MapPause)return;
  if(furnishMode||buildMode||outdoorMode)return;
  const speed=householdSpeed.toggle(game,{blocked:dialogueNeedsDecision(game)||careerPhone.interviewNeedsDecision()});
  timeUI.renderSpeed(speed);
  toast(speed === 3 ? 'Ускорение времени ×3' : 'Обычная скорость');
}
function updateAutoButton() {
  timeUI.renderAutonomy(game.autonomy.enabled);
}
function toggleAutonomy(){
  if(furnishMode||buildMode||outdoorMode)return;
  const changed=applyLocalAutonomy(localCommandOwner(activeHudResident()),game,legacyOwnerTopology.mapping,!game.autonomy.enabled);
  if(!changed.ok)return;
  const enabled=changed.enabled;
  restartAutonomyWait();
  if(enabled){const actor=contextActor();if(actor&&!actor.action)actor.event='Свободное время';}
  updateAutoButton();
  save(true);
  toast(enabled ? 'Автономность включена. Жители скоро решат, чем заняться.'
    : 'Автономность выключена. Жители ждут твоих команд.');
}
updateAutoButton();
// W4-B: no second wallet, only a presentation of the single family credits balance.
const familyFunds=$('family-balance-chip');
let shownFamilyCredits=null;
function updateFamilyBalance(){
  const amount=game.shop?.credits??0;
  if(amount===shownFamilyCredits)return;
  shownFamilyCredits=amount;
  familyFunds.textContent=(r91Candidate?'':'Семья · ')+amount.toLocaleString('ru-RU')+' кр.';
  familyFunds.setAttribute('aria-label',
    'Общий баланс семьи '+amount+' кредитов. Открыть финансы');
}
// The compact career line follows the selected person, even while the avatar
// is physically away. It does not create a second work clock or state.
const workHud=document.createElement('small');
workHud.id='career-work-hud';
workHud.className='career-work-hud';
workHud.hidden=true;
$('dashboard').append(workHud);
const incidentBadge=document.createElement('b');
incidentBadge.id='career-incident-badge';
incidentBadge.className='career-incident-badge';
incidentBadge.hidden=true;
$('career-phone-toggle').append(incidentBadge);
function refreshIncidentNotifications(){
  const ids=residentIdsForSimulation(game).filter(id=>pendingWorkIncident(game,id));
  incidentBadge.hidden=ids.length===0;
  incidentBadge.textContent=String(ids.length);
  $('career-phone-toggle').setAttribute('aria-label',
    ids.length?'Рабочие ситуации: '+ids.length+' требуют решения. Открыть смартфон':
      'Открыть работу и график выбранного жителя');
}
function updateCareerHud(){
  // Presence changes independently of the selected resident, including extra adults.
  syncResidentPickerWorkStatus(game,id=>$('pick-'+id));
  const id=activeHudResident();
  if(r91Hud){
    const rows=residentIdsForSimulation(game).map(who=>{const tone=moodTone(getActor(game,who)?.mind?.mood?.value);return {id:who,name:residentDisplayName(game,who),selected:who===id,tone:tone.color,mood:tone.label};});
    r91Hud.renderResidents(rows);
    const actor=getActor(game,id);r91Hud.renderLife({name:residentDisplayName(game,id),mood:moodTone(actor?.mind?.mood?.value),needs:Object.fromEntries(NEEDS.map(k=>[k,needPresentation(actor.needs[k])]))});
  }
  const status=residentWorkStatus(game,id);
  workHud.hidden=!status;
  const pending=game.careerSystem?.byResident?.[id]?.currentShift?.incident;
  workHud.textContent=(pending?.choiceId===null?'📩 Рабочая ситуация · ':'')+(status?.label||'');
}
const residentSwitch=$('dashboard').querySelector('.resident-switch');
mountNeedPictures(document);
if(r91Candidate)r91Hud=mountR91Hud({document,element:$,onActiveTap:handleResidentPickerTap,
 mayInteract:()=>!dialogueNeedsDecision(game)&&!buildMode&&!furnishMode&&!outdoorMode,
 portraitKey:id=>registryPortraitKey(id,(!HOUSEHOLD_IDS.includes(id)||meshyPreferred&&loadingProgress.stages().some(stage=>stage.id===id&&stage.status==='ready'))?residentVisualOwner(game,id):null),
 readPortrait:key=>sharedRegistryPortraitCache(window).read(key),
 peekPortrait:key=>sharedRegistryPortraitCache(window).peek(key),
 legacyPortraitAllowed:id=>HOUSEHOLD_IDS.includes(id)&&meshyPreferred&&loadingProgress.stages().some(stage=>stage.id===id&&stage.status==='ready')
});
const casDetails=document.createElement('section');
const extraLearnedInterests=document.createElement('div');extraLearnedInterests.id='extra-learned-interests';extraLearnedInterests.className='mind-preferences';
const extraLearnedReason=document.createElement('p');extraLearnedReason.className='cas-detail-job';
const extraAspirationCards=document.createElement('div');extraAspirationCards.id='extra-aspiration-card';
const extraBiography=document.createElement('details');extraBiography.className='gc-task-details';
const extraBiographySummary=document.createElement('summary');extraBiographySummary.textContent='Биография';
const extraBiographyBody=document.createElement('div');extraBiographyBody.id='extra-biography';extraBiography.append(extraBiographySummary,extraBiographyBody);
extraBiography.addEventListener('toggle',()=>{
 if(!extraBiography.open)return;
 requestAnimationFrame(()=>{
  if(!extraBiography.open||casDetails.hidden)return;
  const panel=casDetails.getBoundingClientRect(),section=extraBiography.getBoundingClientRect();
  const delta=section.height+16<=panel.height?Math.max(0,section.bottom-panel.bottom+9):section.top-panel.top-9;
  casDetails.scrollTop+=delta;
 });
});
const extraOpportunities=document.createElement('details');extraOpportunities.className='gc-task-details';
const extraOpportunitiesSummary=document.createElement('summary');extraOpportunitiesSummary.textContent='Возможности';
const extraOpportunitiesBody=document.createElement('div');extraOpportunitiesBody.id='extra-opportunities';
extraOpportunities.append(extraOpportunitiesSummary,extraOpportunitiesBody);
extraOpportunities.addEventListener('toggle',()=>{if(extraOpportunities.open)refreshOpportunities(extraOpportunitiesBody,activeHudResident(),true);});
const extraTaskDetails=document.createElement('details');extraTaskDetails.className='gc-task-details';
const extraTaskSummary=document.createElement('summary');extraTaskSummary.textContent='Задания · сегодня и неделя';
const extraTaskCards=document.createElement('div');extraTaskCards.id='extra-recurring-cards';
extraTaskDetails.append(extraTaskSummary,extraTaskCards);
casDetails.id='cas-resident-details';casDetails.className='cas-resident-details';
casDetails.hidden=true;casDetails.setAttribute('aria-label','Личное управление жителем');
$('dashboard').insertAdjacentElement('beforebegin',casDetails);
const casSceneTags=document.createElement('div');
casSceneTags.className='cas-scene-tags';casSceneTags.id='cas-scene-tags';
document.querySelector('.app-shell').append(casSceneTags);
const casTags=new Map(),casButtons=new Map();
let lastCasDetailsKey='';
// Actual compact HUD grows by one row with 3–4 people. Anchor the extra
// panel ABOVE its current bounding box, never over another resident's button.
function alignCasDetails(){
 const shell=document.querySelector('.app-shell').getBoundingClientRect();
 const hud=$('dashboard').getBoundingClientRect();
 const bottom=Math.max(8,Math.ceil(shell.bottom-hud.top+8))+'px';
 casDetails.style.bottom=bottom;
 const host=document.querySelector('.app-shell');
 if(host.style.getPropertyValue('--resident-panel-bottom')!==bottom)host.style.setProperty('--resident-panel-bottom',bottom);
}
window.addEventListener('resize',alignCasDetails);
function appendAddressedSharedPicker(host,id,peers,existingPeer=null){
 if(!peers.length)return;
 const peer=existingPeer||document.createElement('select');
 if(!existingPeer){
   peer.className='cas-peer-select';peer.setAttribute('aria-label','Получатель подарка');
   for(const p of peers){const opt=document.createElement('option');opt.value=p.id;opt.textContent=p.name;peer.append(opt);}
   host.append(peer);
 }
 const panel=document.createElement('div');panel.className='conversation-options';
 const label=document.createElement('strong');label.textContent='Подарки и совместный досуг';panel.append(label);
 const queue=(mode,choiceId,targetInstanceId=null)=>{
   if(dialogueNeedsDecision(game)||activeHudResident()!==id||buildMode||furnishMode||outdoorMode)return;
   if(!queueLocalShared(id,peer.value,mode,choiceId,targetInstanceId)){toast('Действие недоступно: проверь предмет и собеседника');return;}
   save(true);closeSocialPickers();renderCasDetails(true);renderQueuePanel(true);toast('Действие добавлено в очередь');
 };
 for(const item of inventoryFor(game,id))panel.append(conversationButton('Подарить: '+GIFT_CATALOG[item.type].label,()=>queue('gift',item.id)));
 if(!inventoryFor(game,id).length){const note=document.createElement('small');note.textContent='Инвентарь подарков пуст';panel.append(note);}
 panel.append(conversationButton(LEISURE_CATALOG.games.label,()=>queue('leisure','games')));
 for(const choiceId of ['books','music','tv']){
   const target=resolveActionFurniture(game.world,choiceId==='books'?'hobby':choiceId==='tv'?'tv':'music');
   const button=conversationButton(LEISURE_CATALOG[choiceId].label,()=>{
     if(choiceId==='music'&&!musicMutedByPlayer&&(!musicAudio.status().enabled||!musicAudio.status().running))
       void musicAudio.enable().then(()=>refreshMusicAudioButton());
     if(target)queue('leisure',choiceId,target.instanceId);
   });
   button.disabled=!target;panel.append(button);
 }
 host.append(panel);
}
function appendAddressedBranchPicker(host,id,peers,existingPeer=null,category=null){
 if(!peers.length)return;
 const peer=existingPeer||document.createElement('select');
 if(!existingPeer){
   peer.className='cas-peer-select';peer.setAttribute('aria-label','Персонаж для общения');
   for(const p of peers){const opt=document.createElement('option');opt.value=p.id;opt.textContent=p.name;peer.append(opt);}
   host.append(peer);
 }
 const panel=document.createElement('div');panel.className='conversation-options';
 const refresh=()=>{
   panel.replaceChildren();
   const target=peer.value;
   const choices=addressedBranchChoices(game,id,target).filter(x=>!category||x.category===category);
   if(!choices.length){const note=document.createElement('small');note.textContent='Собеседник сейчас недоступен';panel.append(note);return;}
   const select=document.createElement('select');select.className='cas-peer-select';
   select.setAttribute('aria-label','Действие с выбранным персонажем');
   const note=document.createElement('small');
   for(const action of choices){
     const opt=document.createElement('option');opt.value=action.id;opt.textContent=action.label+(action.enabled?'':' · недоступно');
     opt.disabled=!action.enabled;select.append(opt);
   }
   const first=choices.find(x=>x.enabled);if(first)select.value=first.id;
   const button=conversationButton('В очередь · действие',()=>{
     if(dialogueNeedsDecision(game)||activeHudResident()!==id||buildMode||furnishMode||outdoorMode)return false;
     const action=addressedBranchChoices(game,id,target).find(x=>x.id===select.value&&x.enabled);
     if(!action){toast('Условия общения изменились');refresh();return false;}
     if(['romance.date','romance.propose','romance.marry','romance.breakup','romance.divorce'].includes(action.id)&&!window.confirm(action.label+'?'))return false;
     if(!queueLocalSocial(id,target,action.id)){toast('Действие сейчас недоступно');refresh();return false;}
     save(true);closeSocialPickers();renderCasDetails(true);renderQueuePanel(true);toast('Действие добавлено в очередь');return true;
   });
   const sync=()=>{const selected=choices.find(x=>x.id===select.value);button.disabled=!selected?.enabled;
     note.textContent=selected?.reason||(!first?choices.find(x=>x.reason)?.reason:'')||'';};
   select.addEventListener('change',sync);sync();panel.append(select,note,button);
   if(!category||category==='romance'){
     const prefs=romancePreferenceSummary(game.socialGraph,id,target);
     if(prefs)for(const [kind,label,values] of [
       ['boundary','Романтическое общение',['open','closed']],
       ['touchBoundary','Прикосновения',['open','closed']],
       ['exclusivity','Ожидание верности',['exclusive','open']]
     ]){
       const control=document.createElement('select');control.className='cas-peer-select';control.setAttribute('aria-label',label);
       for(const value of values){const opt=document.createElement('option');opt.value=value;
         opt.textContent=label+' · '+({open:kind==='exclusivity'?'открытые ожидания':'открыто',closed:'закрыто',exclusive:'исключительность'}[value]);control.append(opt);}
       control.value=prefs[kind];
       control.addEventListener('change',()=>{
         if(dialogueNeedsDecision(game)||activeHudResident()!==id||buildMode||furnishMode||outdoorMode){refresh();return;}
         if(setRomancePreference(game.socialGraph,id,target,kind,control.value)){save(true);refresh();}
       });
       panel.append(control);
     }
   }
 };
 peer.addEventListener('change',refresh);host.append(panel);refresh();
}
function appendAddressedTopicPicker(host,id,peers,existingPeer=null){
 if(!peers.length)return;
 const peer=existingPeer||document.createElement('select');
 if(!existingPeer){
   peer.className='cas-peer-select';peer.setAttribute('aria-label','Другой собеседник');
   for(const p of peers){const opt=document.createElement('option');opt.value=p.id;opt.textContent=p.name;peer.append(opt);}
   host.append(peer);
 }
 const topic=document.createElement('select');topic.className='cas-peer-select';
 topic.setAttribute('aria-label','Тема беседы');
 for(const [key,value] of Object.entries(CONVERSATION_TOPICS)){
   const opt=document.createElement('option');opt.value=key;opt.textContent=value.label;topic.append(opt);
 }
 const button=conversationButton('В очередь · беседа',()=>{
   if(dialogueNeedsDecision(game)||activeHudResident()!==id||buildMode||furnishMode||outdoorMode)return false;
   const task=queueLocalConversation(id,peer.value,topic.value);
   if(!task){toast('Беседа недоступна: собеседник отсутствует или занят');return false;}
   save(true);closeSocialPickers();renderCasDetails(true);renderQueuePanel(true);
   toast('Беседа добавлена в очередь');return true;
 });
 host.append(topic,button);
}
function renderCasDetails(force=false){
 alignCasDetails();
 const id=activeHudResident(),row=residentRoster(game,id).find(x=>x.id===id);
 casDetails.hidden=!row||!independentRuntime()&&row.legacy||casDetailsOpenId!==id;
 if(independentRuntime()||!row?.legacy)$('mind-toggle').setAttribute('aria-expanded',String(!casDetails.hidden));
 if(casDetails.hidden){profileStopGate.clear();lastCasDetailsKey='';return;}
 renderLearnedInterests(extraLearnedInterests,id);
 const reason=currentAutonomyReason(game,id,getActor(game,id));
 extraLearnedReason.hidden=!reason;
 extraLearnedReason.textContent=extraLearnedReason.hidden?'':reason;
 renderPersonalAspiration(extraAspirationCards,id);
 renderBiography(extraBiographyBody,game,id);
 if(extraOpportunities.open)refreshOpportunities(extraOpportunitiesBody,id);
 renderPersonalTaskCards(extraTaskCards,id);
 const pending=pendingActions(game.actionQueues,id);
 const blockedTasks=blockedActions(game.actionQueues,id);
 const currentActor=getActor(game,id);
 const key=JSON.stringify([row,game.paused,buildMode,furnishMode,outdoorMode,
   pending,blockedTasks,currentActor?.event,currentActor?.mind?.wish,currentActor?.action?.id,
   currentActor?.action?.phase,currentActor?.action?.mirrorPractice,
   game.world.furniture.revision,game.world.outdoors?.revision,game.kitchen?.dirtyDishes,game.kitchen?.pantry,game.kitchen?.prepared,game.kitchen?.deliveries?.length,currentActor?.skills?.xpById?.cooking,currentActor?.createdWorks,inventoryFor(game,id),game.additionalSocial?.seq,game.additionalSocial?.phase,game.additionalSocial?.actionId,game.additionalSocial?.shared,game.artMarket?.byResident?.[id],game.shop.credits,Math.floor(game.minutes/15),Object.values(game.world.outdoors?.gardens||{}).map(g=>[g.lastWateredAt,g.harvestedAt,g.plantedAt])]);
 if(!force&&key===lastCasDetailsKey)return;
 // Native iOS select remains mounted while its picker is open.
 if(!force&&casDetails.contains(document.activeElement)&&
    document.activeElement?.tagName==='SELECT')return;
 profileStopGate.clear();
 lastCasDetailsKey=key;
 const heading=document.createElement('div');heading.className='cas-detail-heading';
 const name=document.createElement('strong');name.textContent=row.name;
 const status=document.createElement('span');
 const activeExtra=currentActor?.action;
 const extraLabel=activeExtra
   ?(showerActionLabel(activeExtra)||mirrorActionLabel(activeExtra)||CAS_ACTIONS.find(([actionId])=>actionId===activeExtra.id)?.[1]||
     (activeExtra.id==='move'?'Идти':activeExtra.id==='paint'?(activeExtra.paintMode==='practice'?'Практика живописи':'Работа над картиной'):['music','hobby'].includes(activeExtra.id)?(getActivityDefinition(HOBBY_ACTIVITIES,activeExtra.activityId)?.label||'Музыка'):'Занятие')):null;
 const currentStatus=visibleActionPhase(extraLabel,activeExtra?.phase,{paused:game.paused});
 status.textContent=row.workLabel||(row.away?'На работе':
   activeExtra?currentStatus.text:currentActor?.event||'Дома');
 const close=document.createElement('button');close.type='button';close.id='cas-details-close';close.textContent='×';close.setAttribute('aria-label','Закрыть панель жителя');close.addEventListener('click',()=>{casDetailsOpenId=null;renderCasDetails(true);$('mind-toggle').focus({preventScroll:true});});
 heading.append(name,status,close);
 const job=document.createElement('p');job.className='cas-detail-job';
 job.textContent=(row.career?row.career+(row.rank?' · '+row.rank:''):'Без работы')+
   ' · '+(row.away?'Вне участка':'На участке')+' · в плане '+row.queued;
 const actions=document.createElement('div');actions.className='cas-detail-actions';
 const add=(label,handler,disabled=false,reason='')=>{
   const b=document.createElement('button');b.type='button';b.textContent=label;
   b.disabled=disabled;
   if(disabled){
     b.title=reason||'Действие сейчас недоступно';
     b.setAttribute('aria-label',label+' · недоступно: '+b.title);
   }else b.setAttribute('aria-label',label+' · доступно');
   b.addEventListener('click',handler);actions.append(b);return b;
 };
 add('💼 Карьера',()=>careerPhone.openWork());
 add('Отношения',openRelationshipCard);
 add('◎ Камера',()=>focusSelectedCamera(id),row.away);
 const blocked=row.away||buildMode||furnishMode||outdoorMode;
 const unavailableReason=row.away?'Житель сейчас на работе':
   'Закрой режим редактирования участка';
 const gardenWish=currentActor?.mind?.wish;
 if(gardenWish?.id?.startsWith('garden.')){
   const command=gardenWishCommand(game,id);
   add('Хочет: '+(WISHES[gardenWish.id]?.label||'Уход за растением'),()=>{
     if(activeHudResident()!==id||dialogueNeedsDecision(game)||buildMode||furnishMode||outdoorMode)return;
     const live=gardenWishCommand(game,id);
     if(!live||live.instanceId!==command?.instanceId||live.actionId!==command?.actionId||
       getActor(game,id)?.mind?.wish?.plantedAt!==gardenWish.plantedAt){renderCasDetails(true);return;}
     if(scheduleCommand(live,id))renderCasDetails(true);
   },blocked||!command,blocked?unavailableReason:'Растение недоступно');
 }
 if(currentActor?.mind?.wish?.id==='pool.swim'){
   const command=poolWishCommand(game,id);
   add('Хочет: '+WISHES['pool.swim'].label,()=>{
     if(activeHudResident()!==id||dialogueNeedsDecision(game)||buildMode||furnishMode||outdoorMode)return;
     const live=poolWishCommand(game,id);
     if(!live||live.poolId!==command?.poolId){renderCasDetails(true);return;}
     if(scheduleCommand(live,id))renderCasDetails(true);
   },blocked||!command,blocked?unavailableReason:'Бассейн недоступен');
 }
 for(const item of inventoryFor(game,id).filter(item=>item.type==='book')){
   add('Читать свою книгу · подарок сохраняется',()=>{
     if(scheduleCommand({type:'activity',activityId:READING_ACTIVITY_ID,contentId:READING_CONTENT_ID,inventoryItemId:item.id},id))closeMindPanel();
   },blocked||!resolveActionFurniture(game.world,'hobby'),blocked?unavailableReason:'Нужен книжный шкаф');
 }
 if(game.additionalSocial&&[game.additionalSocial.initiator,game.additionalSocial.partner].includes(id)&&!game.additionalSocial.conversation){
   const session=game.additionalSocial,owner=localCommandOwner(id);
   const stop=add('Прервать общение',()=>{
     if(stop.isConnected&&window.confirm('Прервать общение?'))executeLocalSpecialStop(owner,session,'profile',stop);
   });
   if(!localSpecialStopKind(owner,game,legacyOwnerTopology.mapping,session))stop.disabled=true;
 }
 if(activeExtra&&!row.away){
   const renderedRoot=game,ordinary=ordinaryPersonalStopKind(activeExtra);
   const stopToken=ordinary?profileStopGate.issue():null;
   const poolStop=activeExtra.id==='swim';
   const poolIntent=poolStop?createPlayerPoolStopIntent(stopContext('profile')):null;
   const specialOwner=!ordinary&&!poolStop?localCommandOwner(id):null;
   const stop=add('Прервать',()=>{
     const current=stopContext('profile');
     if(!stop.isConnected||!current.ready||current.root!==renderedRoot||current.residentId!==id||
        current.actor!==currentActor||currentActor.action!==activeExtra)return;
     if(!window.confirm(interruptionQuestion(row.name,extraLabel)))return;
     if(ordinary){executeOrdinaryStop(profileStopGate,stopToken,'profile');return;}
     if(poolStop){executePlayerPoolStop(poolIntent,'profile',stop);return;}
     executeLocalSpecialStop(specialOwner,activeExtra,'profile',stop);
   });
   if(poolStop&&!poolIntent||!ordinary&&!poolStop&&!localSpecialStopKind(specialOwner,game,legacyOwnerTopology.mapping,activeExtra))stop.disabled=true;
 }
 const portfolio=document.createElement('div');portfolio.className='mind-painting-works';
 renderPaintingPortfolio(portfolio,currentActor,id,!blocked,()=>renderCasDetails(true));
 casDetails.replaceChildren(heading,job,extraLearnedReason,extraLearnedInterests,extraAspirationCards,extraTaskDetails,extraBiography,extraOpportunities,actions,portfolio);
}
function updateResidentPicker(){
 const rows=residentRoster(game,hudResidentId);
 hudResidentId=activeHudResident();
 $('dashboard').dataset.residents=String(rows.length);
 for(const id of HOUSEHOLD_IDS){const button=$('pick-'+id);if(button)button.hidden=!rows.some(row=>row.id===id);}
 document.querySelector('.app-shell').dataset.casExtraSelected=String(independentRuntime()||!HOUSEHOLD_IDS.includes(hudResidentId));
 for(const row of rows){
   let button=$('pick-'+row.id);
   if(!button){
     button=document.createElement('button');button.id='pick-'+row.id;button.type='button';
     button.addEventListener('click',event=>handleResidentPickerTap(row.id,event));
     residentSwitch.append(button);casButtons.set(row.id,button);
   }
   if(!r91Hud)button.textContent=row.name;
   button.setAttribute('aria-pressed',String(row.id===hudResidentId));
   button.dataset.critical=String(row.priorityValue<30);
 }
 for(const [id,button] of casButtons)if(!rows.some(row=>row.id===id)){
   button.remove();casButtons.delete(id);
 }
 $('resident-name').textContent=hudName();
 $('mind-toggle').setAttribute('aria-label',(HOUSEHOLD_IDS.includes(hudResidentId)?'Профиль: ':'Панель жителя: ')+hudName());
 $('avatar-symbol').textContent=hudResidentId==='alex'?'☺':hudResidentId==='mira'?'✿':'●';
 updateCareerHud();updateFamilyBalance();refreshIncidentNotifications();
 if(!independentRuntime()&&HOUSEHOLD_IDS.includes(hudResidentId))renderMindIdentity();
 renderCasDetails(true);
}
function chooseHudResident(id,{focus=true}={}){
 if(!residentIdsForSimulation(game).includes(id)||!currentNativeLot()||dialogueNeedsDecision(game))return false;
 careerPhone.close({focus:false});setHomeOpen(false);setViewOpen(false);
 if(independentRuntime()||HOUSEHOLD_IDS.includes(id))selectResident(game,id);
 hudResidentId=id;casDetailsOpenId=null;queueVisible=false;
 mindInspectResident=game.selectedSim;
 if(focus){residentDoubleTap.clear();focusSelectedCamera(id);}
 closeInsightPanel();
 conversationTopicPicker=false;sharedPicker=false;branchPicker=false;
 socialMenuCategory=null;socialContextVisible=false;socialAnchor=null;
 select(null);closeMindPanel();queueInspectResident=activeHudResident();
 updateResidentPicker();
 renderSocialContext();renderConversationPanel();renderSharedPanel();
 renderBranchPanel();renderSocialMenu();renderQueuePanel();
 save(true);toast('Выбран житель: '+hudName());return true;
}
// A single tap selects synchronously. Only a second consecutive physical tap
// on the same resident within the gesture window starts camera movement.
function handleResidentPickerTap(id,event){
 if(!chooseHudResident(id,{focus:false})){residentDoubleTap.clear();return;}
 cancelSelectedCameraFocus();
 const physical=event.detail>0||event.pointerType==='touch'||event.pointerType==='pen';
 if(residentDoubleTap.tap(id,performance.now(),physical))focusSelectedCamera(id);
}
for(const id of HOUSEHOLD_IDS)
 $('pick-'+id).addEventListener('click',event=>handleResidentPickerTap(id,event));
document.addEventListener('pointerdown',event=>{
 if(!residentSwitch.contains(event.target)&&!$('r91-active')?.contains(event.target))residentDoubleTap.clear();
},true);
document.addEventListener('visibilitychange',()=>residentDoubleTap.clear());
updateResidentPicker();
// The complete profile button is one touch target, including its text.
 // Camera focus remains on the resident picker's deliberate double tap and
 // the explicit find-resident control; do not nest a second touch action.
// W1-B.3a: the existing phone now shows live shift presence, pay and attendance.
// RC01: this composition root remains the only browser save authority.
// All live mutations happen after the existing writer verifies its bytes.
function executeCareerApplication(expectedRoot,id,careerId){
 const rejected=reason=>({ok:false,reason});
 if(careerApplicationWriting||queueEditWriting||expectedRoot!==game||!canWriteGameSave()||
   activeHudResident()!==id||!residentIdsForSimulation(game).includes(id)||
   furnishMode||buildMode||outdoorMode||dialogueNeedsDecision(game)||!careerPhone.isOpen())
  return rejected('application-unavailable');
 careerApplicationWriting=true;
 try{
  const known=[...savedBiographyKeys];let result;
  if(mobR4QA){
   if(!isIndependentIntegratedHousehold(game)||!independentStorageSession||
      independentStorageSession.root!==game||independentStorageSession.initial)return rejected('storage-locked');
   result=independentStorageSession.submitCareerApplication(game,id,careerId,known);
   if(!result.ok){
    if(!independentStorageSession.verify())propagateIndependentStorageLock();
    return result;
   }
  }else{
   const detached=cloneCareerApplicationState(game);
   if(!detached.ok)return detached;
   const candidate=detached.candidate,plan=prepareCareerApplication(game,candidate,id,careerId,known);
   if(!plan.ok)return plan;
   if(expectedRoot!==game||activeHudResident()!==id||!canWriteGameSave())return rejected('application-unavailable');
   const saved=writeGameCandidate(candidate,careerApplicationWriteToken);
   if(!saved.ok)return saved;
   try{plan.adopt();}catch{fenceUncertainV1Write();return rejected('uncertain-write');}
   result={ok:true,messages:plan.messages,nextBiographyKeys:plan.nextBiographyKeys};
  }
  // Verified commit is final. Presentation cannot turn it into a retry.
  savedBiographyKeys=new Set(result.nextBiographyKeys);saveFailureNotified=false;
  try{
   for(const message of result.messages)toast(message,{record:false});
   refreshNotificationPhone();
  }catch(error){console.warn('Career application presentation failed after commit',error);}
  return {ok:true};
 }finally{careerApplicationWriting=false;}
}
// WK01 uses the same exclusive career/queue/STOP writer.
function executeCareerDeparture(expectedRoot,id,employmentId,shiftId){
 const rejected=reason=>({ok:false,reason});
 if(careerApplicationWriting||queueEditWriting||expectedRoot!==game||!canWriteGameSave()||
   activeHudResident()!==id||!residentIdsForSimulation(game).includes(id)||
   furnishMode||buildMode||outdoorMode||dialogueNeedsDecision(game)||!careerPhone.isOpen())
  return rejected('departure-unavailable');
 const contract=game.careerSystem?.byResident?.[id],shift=contract?.currentShift;
 if(!contract||!shift||contract.employmentId!==employmentId||shift.id!==shiftId)return rejected('stale-departure');
 careerApplicationWriting=true;
 try{
  const known=[...savedBiographyKeys];let result;
  if(mobR4QA){
   if(!isIndependentIntegratedHousehold(game)||!independentStorageSession||
      independentStorageSession.root!==game||independentStorageSession.initial)return rejected('storage-locked');
   result=independentStorageSession.requestCareerDeparture(game,id,employmentId,shiftId,known);
   if(!result.ok){
    if(!independentStorageSession.verify())propagateIndependentStorageLock();
    return result;
   }
  }else{
   const detached=cloneCareerApplicationState(game);
   if(!detached.ok)return detached;
   const candidate=detached.candidate,plan=prepareCareerDeparture(game,candidate,id,employmentId,shiftId,known);
   if(!plan.ok)return plan;
   if(expectedRoot!==game||activeHudResident()!==id||!canWriteGameSave())return rejected('departure-unavailable');
   if(game.careerSystem?.byResident?.[id]!==contract||contract.currentShift!==shift)return rejected('stale-departure');
   try{plan.validate();}catch{return rejected('stale-departure');}
   const saved=writeGameCandidate(candidate,careerApplicationWriteToken);
   if(!saved.ok)return saved;
   try{plan.adopt();}catch{fenceUncertainV1Write();return rejected('uncertain-write');}
   result={ok:true,messages:plan.messages,nextBiographyKeys:plan.nextBiographyKeys};
  }
  // Verified commit is final. Presentation cannot turn it into a retry.
  savedBiographyKeys=new Set(result.nextBiographyKeys);saveFailureNotified=false;
  try{
   for(const message of result.messages)toast(message,{record:false});
   refreshNotificationPhone();renderQueuePanel(true);
  }catch(error){console.warn('Career departure presentation failed after commit',error);}
  return {ok:true};
 }finally{careerApplicationWriting=false;}
}
function executeRecruitmentStep(expectedRoot,id,expectedApp,command){
 const rejected=reason=>({ok:false,reason});
 if(careerApplicationWriting||queueEditWriting||expectedRoot!==game||!canWriteGameSave()||
   activeHudResident()!==id||!residentIdsForSimulation(game).includes(id)||
   furnishMode||buildMode||outdoorMode||dialogueNeedsDecision(game)||!careerPhone.isOpen())
  return rejected('recruitment-unavailable');
 if(game.recruitmentSystem?.byResident?.[id]!==expectedApp)return rejected('stale-recruitment');
 careerApplicationWriting=true;
 try{
  const known=[...savedBiographyKeys];let result;
  if(mobR4QA){
   if(!isIndependentIntegratedHousehold(game)||!independentStorageSession||
      independentStorageSession.root!==game||independentStorageSession.initial)return rejected('storage-locked');
   result=independentStorageSession.recruitmentStep(game,id,expectedApp,command,known);
   if(!result.ok){
    if(!independentStorageSession.verify())propagateIndependentStorageLock();
    return result;
   }
  }else{
   const detached=cloneCareerApplicationState(game);
   if(!detached.ok)return detached;
   const candidate=detached.candidate,plan=prepareRecruitmentStep(game,candidate,id,expectedApp,command,known);
   if(!plan.ok)return plan;
   if(expectedRoot!==game||activeHudResident()!==id||!canWriteGameSave())return rejected('recruitment-unavailable');
   if(game.recruitmentSystem?.byResident?.[id]!==expectedApp)return rejected('stale-recruitment');
   try{plan.validate();}catch{return rejected('stale-recruitment');}
   const saved=writeGameCandidate(candidate,careerApplicationWriteToken);
   if(!saved.ok)return saved;
   try{plan.adopt();}catch{fenceUncertainV1Write();return rejected('uncertain-write');}
   result={ok:true,messages:plan.messages,nextBiographyKeys:plan.nextBiographyKeys,feedback:plan.feedback};
  }
  // Verified commit is final. Presentation cannot turn it into a retry.
  savedBiographyKeys=new Set(result.nextBiographyKeys);saveFailureNotified=false;
  try{
   for(const message of result.messages)toast(message,{record:false});
   refreshNotificationPhone();
  }catch(error){console.warn('Recruitment step presentation failed after commit',error);}
  return {ok:true,feedback:result.feedback};
 }finally{careerApplicationWriting=false;}
}
const careerPhone=createCareerPhoneUI({
  host:document.querySelector('.app-shell'),trigger:$('career-phone-toggle'),
  financeTrigger:$('family-balance-chip'),getRoot:()=>game,
  getSelectedResident:()=>activeHudResident(),
  setCareerSystem:state=>{
    game.careerSystem=state;applyWorkMoodContext(game);calendarUI.refresh();
  },
  save,notify:toast,onFundsChanged:updateFamilyBalance,
  onSubmitCareerApplication:executeCareerApplication,
  onRequestCareerDeparture:executeCareerDeparture,
  onRecruitmentStep:executeRecruitmentStep,
  portraitKey:id=>registryPortraitKey(id,(!HOUSEHOLD_IDS.includes(id)||meshyPreferred&&loadingProgress.stages().some(stage=>stage.id===id&&stage.status==='ready'))?residentVisualOwner(game,id):null),
  peekPortrait:key=>sharedRegistryPortraitCache(window).peek(key),
  readPortrait:key=>sharedRegistryPortraitCache(window).read(key),
  originalPortrait:id=>HOUSEHOLD_IDS.includes(id)&&meshyPreferred&&loadingProgress.stages().some(stage=>stage.id===id&&stage.status==='ready')?r91Hud?.originalPortrait(id):null,
  onBuyReadyMeal:buyReadyMeal,
  onBuyPantryDelivery:buyPantryDelivery,
  onBuyHomeDelivery:buyHomeDelivery,
  onPayHouseholdBill:(root,id,cycle,anchor)=>root===game&&careerPhone.isOpen()?
    executeLocalEconomy(id,{type:'bill',cycle,anchor}):{ok:false,reason:'stale-invoice'},
  onStartCall:(from,to)=>{
    const previous=structuredClone(game.phoneCalls);
    const result=startPhoneCall(game,from,to);
    if(!result.ok)return result;
    if(!save(true)){game.phoneCalls=previous;return {ok:false,reason:'save-failed'};}
    return result;
  },
  onCancelCall:()=>{
    const previous=structuredClone(game.phoneCalls);
    const result=cancelPhoneCall(game);
    if(result.ok&&!save(true)){game.phoneCalls=previous;return {ok:false,reason:'save-failed'};}
    return result;
  },
  onSelectSportsClub:(who,teamId)=>{
    const actor=getActor(game,who);
    if(!actor)return {ok:false,reason:'unavailable'};
    const previous=structuredClone(actor.sportsFan);
    const result=selectSportsClub(game,who,teamId);
    if(!result.ok)return result;
    if(!save(true)){actor.sportsFan=previous;return {ok:false,reason:'save-failed'};}
    return result;
  },
  onReadSportsNews:(who,matchId)=>{
    const actor=getActor(game,who);
    if(!actor)return {ok:false,reason:'unavailable'};
    const previous={fan:structuredClone(actor.sportsFan),
      mind:structuredClone(actor.mind),event:actor.event};
    const result=readSportsNews(game,who,matchId);
    if(!result.ok)return result;
    if(!save(true)){
      actor.sportsFan=previous.fan;actor.mind=previous.mind;actor.event=previous.event;
      return {ok:false,reason:'save-failed'};
    }
    return result;
  },
  onWatchSportsMatch:(who,tvId)=>{
    const opportunity=sportsWatchOpportunity(game);
    if(activeHudResident()!==who||!opportunity||opportunity.tvId!==tvId||
      residentUnavailableForHome(game,who)||dialogueNeedsDecision(game))
      return {ok:false,reason:'unavailable'};
    const queued=scheduleCommand({type:'object',actionId:'tv',targetInstanceId:tvId},who);
    return {ok:queued,reason:queued?null:'queue-unavailable'};
  },
  onInviteSportsMatch:(who,tvId,matchId,other)=>{
    const opportunity=sportsWatchOpportunity(game);
    if(activeHudResident()!==who||who===other||!residentIdsForSimulation(game).includes(other)||game.paused||!opportunity||
      opportunity.tvId!==tvId||opportunity.matchId!==matchId||
      residentUnavailableForHome(game,who)||residentUnavailableForHome(game,other)||
      game.phoneCalls?.active||dialogueNeedsDecision(game))
      return {ok:false,reason:'unavailable'};
    const queued=scheduleCommand({type:'shared',targetId:other,mode:'leisure',
      choiceId:'tv',targetInstanceId:tvId,sportsMatchId:matchId},who);
    return {ok:queued,reason:queued?null:'queue-unavailable'};
  },
  onOpenChange:id=>updatePhoneProps(id),
  onIncidentChanged:()=>{updateCareerHud();refreshIncidentNotifications();},
  selectResident:id=>chooseHudResident(id),
  canOpen:()=>!furnishMode&&!buildMode&&!outdoorMode&&!dialogueNeedsDecision(game),
  beforeOpen:()=>{
    calendarUI.close();closeCalendarAnchorPanel();setHomeOpen(false);
    closeMindPanel();closeInsightPanel();setViewOpen(false);closeSocialContext();select(null);
  }
});
refreshNotificationPhone=()=>careerPhone.refreshNotifications();
function openWorkIncident(residentId){
  if(!pendingWorkIncident(game,residentId))return false;
  return careerPhone.openIncident(residentId);
}
const shiftSummary=createCareerShiftSummaryUI({
  host:document.querySelector('.app-shell'),getRoot:()=>game,
  shouldDefer:()=>dialogueNeedsDecision(game)||careerPhone.isOpen()||
    residentIdsForSimulation(game).some(id=>residentWorkPhase(game,id)==='returning')||
    document.querySelector('.life-calendar:not([hidden])')!==null,
  onDismissal:residentId=>{
    if(activeHudResident()!==residentId)chooseHudResident(residentId);
    careerPhone.openWork();
  }
});
// Presentation-only HUD preference: never touches simulation or household saves.
createHudPanel({
  panel:$('dashboard'),toggle:$('hud-toggle'),
  readPreference:()=>localStorage.getItem(HUD_COMPACT_KEY),
  writePreference:value=>localStorage.setItem(HUD_COMPACT_KEY,value),
  onChange:compact=>{
    if(compact){closeMindPanel();closeInsightPanel();}
    requestAnimationFrame(relayoutSocialPanels);
  }
});
$('save-btn').addEventListener('click', () => {
  if(save())setViewOpen(false,{restoreFocus:true});
});
$('save-recovery-btn').addEventListener('click',()=>{setViewOpen(false);saveRecoveryUI.open();});
document.addEventListener('click',event=>{
 if(event.target?.closest?.('[data-save-recovery]'))saveRecoveryUI.open({reason:'write-not-confirmed'});
});
// QSK-09: manual file backup with explicit read-only preview and atomic restore.
let pendingBackup=null;
const backupDialog=$('backup-review');
function backupText(summary){
  return 'Жителей: '+summary.residents+' · день '+(Math.floor(summary.minutes/1440)+1)+
    ' · деньги: '+(summary.credits===null?'нет данных':summary.credits)+
    ' · мебель: '+(summary.items===null?'не указана':summary.items)+
    ' · очередь: '+summary.queued;
}
const closeBackup=()=>{
  independentStorageSession?.cancelBackupPreview?.(pendingBackup);
  portablePreviewPaused=false;pendingBackup=null;
  if(backupDialog.open)backupDialog.close();
};
$('backup-export-btn').addEventListener('click',()=>{
  if(!save(true)){toast('Копия не создана: сначала требуется успешное сохранение');return;}
  const backup=mobR4QA?independentStorageSession?.exportBound():exportV1BackupText(localStorage,SAVE_KEY);
  if(!backup?.ok){propagateIndependentStorageLock();toast('Невозможно создать копию: сейв недоступен');return;}
  const blob=new Blob([backup.text],{type:'application/json;charset=utf-8'});
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=url;
  link.download=(independentStorageSession?.format==='city'?'blins-lifesim-city-':mobR4QA?'blins-lifesim-registry-':'blins-lifesim-v1-')+new Date().toISOString().slice(0,10)+'.json';
  document.body.append(link);
  link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
  toast('Копия подготовлена · сохрани файл в «Файлы»');
});
const canRestoreGameSave=()=>bootReadyToSave&&saveWriteLease&&!restoreReloadPending&&!v1WriteUncertain&&!boundWriteUncertain&&(!mobR4QA||!saveStorageLocked);
$('backup-import-btn').addEventListener('click',()=>{
  if(v1WriteUncertain||boundWriteUncertain){toast('Перезагрузите игру перед восстановлением');return;}
  if(!canRestoreGameSave()){toast('Восстановление сейчас недоступно');return;}
  $('backup-file').value='';
  $('backup-file').click();
});
$('backup-file').addEventListener('change',async event=>{
  if(v1WriteUncertain||boundWriteUncertain)return;
  if(!canRestoreGameSave())return;
  closeBackup();
  const file=event.target.files?.[0];
  if(!file)return;
  if(file.size>(independentStorageSession?.format==='city'?96_000_000:mobR4QA?48_003_072:MAX_V1_BACKUP_BYTES)){toast('Файл слишком большой');return;}
  let text;
  try{text=await file.text();}catch{toast('Не удалось прочитать файл');return;}
  if(!canRestoreGameSave())return;
  const checked=mobR4QA?independentStorageSession.previewBound(text):validateV1BackupText(text);
  if(!checked.ok){propagateIndependentStorageLock();toast(checked.reason==='bound-source-mismatch'?'Копия не относится к исходному сохранению этого сеанса MOB':'Файл повреждён или несовместим с текущей версией');return;}
  pendingBackup=checked;
  if(independentStorageSession?.format==='city')portablePreviewPaused=true;
  $('backup-current').textContent=backupText(independentStorageSession?.format==='city'?checked.currentSummary:mobR4QA?{...backupSummary(game),residents:residentIdsForSimulation(game).length}:backupSummary(game));
  $('backup-incoming').textContent=backupText(checked.summary);
  $('backup-filename').textContent=file.name;
  setViewOpen(false);
  backupDialog.showModal();
  $('backup-apply').focus({preventScroll:true});
});
$('backup-cancel').addEventListener('click',closeBackup);
backupDialog.addEventListener('close',()=>{independentStorageSession?.cancelBackupPreview?.(pendingBackup);pendingBackup=null;portablePreviewPaused=false;});
$('backup-apply').addEventListener('click',()=>{
  if(!canRestoreGameSave()||!pendingBackup)return;
  if(!bootReadyToSave){toast('Дождись готовности игры');return;}
  // A legacy tab can have a preview open when another tab activates the
  // registry. Recheck at confirmation, not only when the file was read.
  const result=mobR4QA?independentStorageSession.restoreBound(pendingBackup):commitV1Backup(localStorage,SAVE_KEY,pendingBackup,{blockedByKey:registryReleaseKey});
  if(!result.ok){
    if(!mobR4QA&&result.reason==='uncertain-write'){fenceUncertainV1Write();closeBackup();return;}
    propagateIndependentStorageLock();
    if(boundWriteUncertain){closeBackup();return;}
    if(result.reason==='registry-active-in-another-tab'){markOwnerStorageLocked();toast('Реестр уже открыт в другой вкладке. Перезагрузи игру для восстановления копии.');return;}
    toast(result.reason==='quota'?'Недостаточно места для восстановления':
      'Не удалось подтвердить восстановление');
    return;
  }
  retireOwnerReadForReload();
  backupDialog.close();
  window.location.reload();
});
$('reset-btn').addEventListener('click', () => {
  if(!saveWriteLease||!bootReadyToSave||restoreReloadPending)return;
  if(v1WriteUncertain||boundWriteUncertain){toast('Перезагрузите игру перед сбросом');return;}
  if(mobR4QA){
    if(!canWriteGameSave()||!window.confirm('Начать новую жизнь? Текущий прогресс будет заменён. Рекомендуем сначала скачать резервную копию.'))return;
    const result=independentStorageSession.reset({confirmed:true});
    if(!result.ok){verifyIndependentStorage();toast('Не удалось подтвердить сохранение новой игры');return;}
    retireOwnerReadForReload();window.location.reload();return;
  }
  if (!window.confirm('Начать новую жизнь? Текущее сохранение будет заменено.')) return;
  // Never replace a running family when Safari cannot persist the new one.
  const previous=game,previousHud=hudResidentId,enabled=game.autonomy.enabled;
  const fresh=newHousehold();
  setHouseholdAutonomy(fresh,enabled);
  queueGate.clear();clearStopGates();ownerReader.revoke();game=fresh;hudResidentId='alex';
  enableArtMarketPilot(game);
  if(!save(true)){
    game=previous;hudResidentId=previousHud;ownerReader.adopt();
    if(!v1WriteUncertain)toast('Новая игра не начата: сохранение недоступно');
    return;
  }
  ownerReader.adopt();
  careerPhone.close({focus:false});shiftSummary.clear();setViewOpen(false);
  closeInsightPanel();calendarUI.reset();resetRuntime();restartAutonomyWait();
  updateAutoButton();updateResidentPicker();select(null);closeMindPanel();
  toast('Новая игра началась');
});
const restoreRequiredDialogue=()=>{if(dialogueNeedsDecision(game))renderConversationPanel(true);};
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden)restoreRequiredDialogue();
});
window.addEventListener('pageshow',restoreRequiredDialogue);
window.addEventListener('pagehide',event=>{
 try{save(true);}finally{
  // Synthetic fault probes exercise save only, never revoke a real grant.
  if(event.isTrusted)retireSaveLease();
 }
});
window.addEventListener('visibilitychange', () => { if (document.hidden) save(true); });
setInterval(() => { if(!casCreation?.isOpen())save(true); }, 8000);

// Graphics setup. WebGL2 remains the default; WebGPU is an explicit setting.
async function boot() {
  let studioSuspended=false,studioHost=null;
  let neighborhoodScene=null,neighborhoodMap=null,cityFollow=false,cityRetryAt=0,cityEditing=false;
  const studioQA=mobDiagnostic&&new URLSearchParams(location.search).get('cas-studio')==='qa';
  const studioEnabled=studioQA||(!mobDiagnostic&&casCreationEnabled(location.search)&&new URLSearchParams(location.search).get('cas-studio')!=='legacy');
  const graphicsRequested=readGraphicsPreference(saveStorage,location.search);
  // Device negotiation can remain pending. A safe escape must exist before
  // awaiting it; do not abandon or destroy an allocation still in flight.
  let graphicsStartupEscape=null;
  if(graphicsRequested==='webgpu'){
    graphicsStartupEscape=document.createElement('button');graphicsStartupEscape.type='button';
    graphicsStartupEscape.id='graphics-startup-webgl2';graphicsStartupEscape.className='startup-retry';
    graphicsStartupEscape.textContent='Запустить в WebGL2';
    graphicsStartupEscape.addEventListener('click',()=>recoverGraphicsMode({storage:saveStorage,href:location.href,
      beforeNavigate:()=>{loadingAborted=true;pendingCityMigration=null;retireOwnerReadForReload();independentStorageSession?.retire?.();retireSaveLease();},
      navigate:href=>restartGraphicsPage(location,href)}));
    $('loading').append(graphicsStartupEscape);
  }
  const graphicsBinding=await prepareGraphicsApplication({pc,canvas,requested:graphicsRequested});
  graphicsStartupEscape?.remove();
  if(!saveWriteLease||loadingAborted||restoreReloadPending){graphicsBinding.disposeUnclaimed();return;}
  const app = new graphicsBinding.Application(canvas, { graphicsDeviceOptions: { alpha: false, antialias: true, preserveDrawingBuffer: false } });
  app.graphicsDevice.maxPixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
  loadingProgress.finish('engine');
  // LOT-E1: read-only PlayCanvas 2.24 AppStats probe for automated profiling.
  // Never activated for ordinary play, never writes game state/save or GPU flags.
  if(new URLSearchParams(location.search).get('lot-e1')==='qa'){
    const numeric=value=>Number.isFinite(value)?value:null;
    window.__LifeSimE1Stats=()=>{
      const s=app.stats;
      return {
        frameTimeMs:numeric(s?.frameTime),fps:numeric(s?.fps),
        drawCallCount:numeric(s?.drawCallCount),
        cpuUpdateMs:numeric(s?.cpuUpdateTime),
        cpuRenderMs:numeric(s?.cpuRenderTime),
        vramBytes:numeric(s?.vramTotalBytes),
        gpuFrameMs:numeric(s?.gpuFrameTime),
        canvasWidth:canvas.width,canvasHeight:canvas.height
      };
    };
  }

  app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
  app.setCanvasResolution(pc.RESOLUTION_AUTO);
  app.scene.ambientLight = new pc.Color(0.69, 0.70, 0.70);
  window.addEventListener('resize', () => {if(!graphicsRestartRequired)app.resizeCanvas();});

  // Q0: game simulation can pause intentionally while PlayCanvas must keep
  // rendering. Observe engine update and real postrender independently, even
  // when game input and ordinary DOM save buttons still work.
  const viewportHealth=createViewportHealth(),sleepPerf=createSleepPerformanceTrace();
  let sleepPerfFrame=null;
  document.addEventListener('visibilitychange',()=>{sleepPerf.discontinuity();sleepPerfFrame=null;});
  viewportHealth.begin(performance.now());
  const viewportPanel=$('viewport-recovery');
  let viewportManual=false,viewportDismissed=null,viewportIssue=null;
  let activeViewportPointers=()=>0;
  let viewportReport='';
  const viewportSnapshot=()=>viewportHealth.inspect(performance.now(),{
    hidden:document.hidden,paused:game.paused||world03MapPause||world03VisualFault||furnishMode||buildMode||outdoorMode||
      dialogueNeedsDecision(game)||shiftSummary.isOpen(),
    mode:outdoorMode?'outdoors':buildMode?'build':furnishMode?'furnish':'play',
    pointers:activeViewportPointers(),
    canvasWidth:canvas.clientWidth,canvasHeight:canvas.clientHeight,
    dpr:app.graphicsDevice.maxPixelRatio,
    outdoorFeatures:game.world.outdoors?.features?.length||0,
    furniture:game.world.furniture?.instances?.length||0
  });
  const refreshViewportPanel=()=>{
    if(graphicsRestartRequired){viewportPanel.hidden=true;return;}
    if(studioSuspended)return;
    const snapshot=viewportSnapshot(),status=snapshot.status;
    const bad=['webgl-lost','update-stall','render-stall'].includes(status);
    if(bad&&viewportIssue!==status){viewportIssue=status;viewportDismissed=null;
      viewportHealth.markError('viewport-'+status,performance.now());}
    if(!bad){viewportIssue=null;viewportDismissed=null;}
    const show=viewportManual||(bad&&viewportDismissed!==status);
    viewportPanel.hidden=!show;
    if(!show)return;
    $('viewport-health-title').textContent=viewportHealthLabel(status);
    $('viewport-health-message').textContent=status==='healthy'
      ?snapshot.paused
        ?'Графика работает. Игровое время или действия сейчас приостановлены намеренно.'
        :'Графика обновляется. Если касания не работают, скопируйте отчёт и проверьте режим управления.'
      :status==='webgl-lost'
        ?'Safari потерял WebGL-контекст. Игра не будет перезагружена без вашего согласия.'
        :status==='update-stall'||status==='render-stall'
          ?'3D перестал отвечать. Можно сохранить прогресс и вручную перезагрузить изображение.'
          :'Проверка продолжается. При сворачивании Safari останавливает кадры — это нормально.';
    viewportReport=viewportHealthReport(viewportSnapshot())+'\n'+sleepPerf.report(performance.now());
    $('viewport-health-details').textContent=viewportReport;
  };
  $('viewport-health-open').addEventListener('click',()=>{
    setViewOpen(false);viewportManual=true;refreshViewportPanel();
  });
  $('viewport-health-close').addEventListener('click',()=>{
    viewportManual=false;viewportDismissed=viewportSnapshot().status;
    viewportPanel.hidden=true;
  });
  $('viewport-health-copy').addEventListener('click',async()=>{
    refreshViewportPanel();
    try{
      if(!navigator.clipboard?.writeText)throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(viewportReport);
      toast('Диагностика 3D скопирована');
    }catch{
      toast('Не удалось скопировать: можно сделать снимок экрана');
    }
  });
  $('viewport-health-reload').addEventListener('click',()=>{
    // A failed write is a hard stop: never erase unsaved household progress.
    if(!save(true)){
      $('viewport-health-message').textContent=
        'Сохранение не удалось. Не перезагружайте страницу, пока Safari не разрешит сохранение.';
      return;
    }
    retireOwnerReadForReload();window.location.reload();
  });
  const retireGraphicsDocument=()=>{
    retireOwnerReadForReload();independentStorageSession?.retire?.();retireSaveLease();
  };
  const canChangeGraphics=()=>{
    if(graphicsRestartRequired)return 'Графический экран остановлен. Нужен перезапуск.';
    if(!bootReadyToSave||casStartupPending)return 'Дождитесь загрузки игры.';
    if(!canWriteGameSave()||v1WriteUncertain||boundWriteUncertain||independentStorageSession?.locked||independentStorageSession?.uncertain)
      return 'Смена режима недоступна: игра должна подтвердить сохранение в этой вкладке.';
    if(casCreation?.isOpen()||studioHost?.active()||buildMode||furnishMode||outdoorMode||document.querySelector('.app-shell').dataset.parcel)
      return 'Завершите редактирование персонажа, дома или участка.';
    if(portablePreviewPaused||backupDialog.open||independentStorageSession?.backupPreviewPending)
      return 'Сначала закройте восстановление из резервной копии.';
    if(careerApplicationWriting||queueEditWriting||dialogueNeedsDecision(game)||careerPhone.interviewNeedsDecision()||shiftSummary.isOpen())
      return 'Сначала завершите текущее действие или ответьте в открытом диалоге.';
    return '';
  };
  const graphicsSettings=mountGraphicsSettings({
    document,window,storage:saveStorage,readReceipt:graphicsBinding.receipt,
    canChange:canChangeGraphics,save:()=>save(true),beforeNavigate:retireGraphicsDocument,
    onOpen:()=>setViewOpen(false)
  });
  // This fence precedes every await, CAS callback and lifecycle autosave.
  // Keep the native writer grant until the user deliberately restarts.
  const fenceGraphicsLoss=()=>{
    if(graphicsRestartRequired)return;
    graphicsRestartRequired=true;loadingAborted=true;bootReadyToSave=false;pendingCityMigration=null;
    retireOwnerReadForReload();independentStorageSession?.retire?.();
    app.autoRender=false;app.renderNextFrame=false;
    viewportPanel.hidden=true;sleepPerf.discontinuity();sleepPerfFrame=null;
    graphicsSettings.showRecovery();
  };
  const stopGraphicsContext=watchGraphicsContext({
    device:app.graphicsDevice,canvas,
    onLost:()=>{
      viewportHealth.loseContext(performance.now());
      if(app.graphicsDevice.isWebGPU)fenceGraphicsLoss();
      refreshViewportPanel();
    },
    onRestored:()=>{if(!graphicsRestartRequired){viewportHealth.restoreContext(performance.now());refreshViewportPanel();}}
  });
  app.once('destroy',stopGraphicsContext);
  app.on('framerender',()=>{
    if(graphicsRestartRequired){app.autoRender=false;app.renderNextFrame=false;}
  });
  if(graphicsRestartRequired)return;
  app.on('postrender',()=>{
    if(studioSuspended||graphicsRestartRequired)return;
    const now=performance.now();viewportHealth.markRender(now);
    const f=sleepPerfFrame;sleepPerfFrame=null;
    if(f&&Number.isFinite(f.end)&&!document.hidden){
      f.render=now-f.end;f.drawCalls=app.stats?.drawCalls?.total;
      sleepPerf.sample(now,f);
    }else if(document.hidden)sleepPerf.discontinuity();
  });
  // This timer is intentionally outside app.on('update'): a broken game loop
  // cannot silence the watchdog while ordinary HTML controls still function.
  window.setInterval(refreshViewportPanel,2600);

  // GFX-02: enhanced colors are the default mobile profile. Real shadow maps
  // remain explicitly opt-in until physical iPhone cost is established.
  const worldLightingMode=new URLSearchParams(location.search).get('gfx');
  const enhancedWorldLighting=worldLightingMode!=='legacy';
  const experimentalWorldShadows=worldLightingMode==='shadows';
  const mat = (hex, opts = {}) => {
    const color = new pc.Color().fromString(hex);
    const m = new pc.StandardMaterial();
    m.diffuse = color;
    if (opts.emissive) { m.emissive = color; m.emissiveIntensity = opts.emissive; }
    if (opts.opacity !== undefined) { m.opacity = opts.opacity; m.blendType = pc.BLEND_NORMAL; m.depthWrite = false; }
    m.metalness = opts.metalness || 0;
    m.shininess = opts.shininess || 28;
    m.update(); return m;
  };
  const M = {
    floor: mat('#e4cdb4'), line: mat('#e9d8c5'), edge: mat('#f0dfce'), wall: mat('#f5ebda'), wall2: mat('#ecf3e8'),
    trim: mat('#d8cab5'), wood: mat('#9f745c'), paleWood: mat('#c99e7d'), dark: mat('#53615c'), cream: mat('#faf5e8'),
    mint: mat('#a7cab6'), green: mat('#477e62'), darkGreen: mat('#315d50'), leaf: mat('#4f986b'), leaf2: mat('#7cb785'),
    pink: mat('#e8b6aa'), peach: mat('#efcfb6'), rust: mat('#bb856f'), slate: mat('#6f8b89'), glass: mat('#badeda', {opacity:0.38}),
    white: mat('#fffdf7'), black: mat('#303c3a'), tan: mat('#be9d86'), blue: mat('#c5dbdd'), yellow: mat('#f7d68d'),
    skin: mat('#c88d6e'), hair: mat('#47382f'), shirt: mat('#4b967d'), trousers: mat('#566675'), rug: mat('#d6b8a5')
  };
  // Data-only SKU colorways reuse the original prefab, navmesh and animation.
  // Only copied mesh instances are tinted; the authored original is unchanged.
  const variantMaterials=new Map();
  // One reusable 2D canvas/texture per physically installed TV; do not upload per frame.
  const sportsTvTextures=new Map();
  if(new URLSearchParams(window.location.search).get('fandom-r1-c')==='qa')
    window.__LifeSimSportsScreenStats=()=>[...sportsTvTextures].map(([tvId,s])=>({tvId,frameKey:s.frameKey}));
  // Meshy is a visual override only: original action, collision, price and saves stay canonical.
  // ?furniture=legacy restores ALL procedural furniture for Safari diagnosis.
  const furnitureVisualMode=new URLSearchParams(window.location.search).get('furniture');
  let refreshSupportVisibility=()=>{};
  const meshyFurniture=createMeshyFurnitureVisual({pc,app,
    enabled:furnitureVisualMode!=='legacy',onReady:()=>refreshSupportVisibility()});
  if(furnitureVisualMode==='qa')window.__LifeSimMeshyFurnitureStats=meshyFurniture.stats;
  const applyItemAppearance=(node,itemDefinitionId)=>{
    const style=FURNITURE_APPEARANCES[furnitureProduct(itemDefinitionId)?.appearanceId];
    if(!style||!node)return;
    const visit=part=>{
      const color=style[part.name];
      if(color&&part.render){
        if(!variantMaterials.has(color))variantMaterials.set(color,mat(color));
        const material=variantMaterials.get(color);
        part.render.material=material;
        for(const mesh of part.render.meshInstances||[])mesh.material=material;
      }
      for(const child of part.children||[])visit(child);
    };
    visit(node);
  };
  // Only actual purchased instances get meshes. A hidden template for a
  // new prefab is EMPTY: the recipe is attached on demand after clone.
  // Each product's modelKey may be mapped to an optimized Meshy GLB later.
  const applySkuModel=(node,itemDefinitionId)=>{
    if(!node)return;
    const product=furnitureProduct(itemDefinitionId);
    const recipe=proceduralFurnitureModel(product?.modelKey);
    if(recipe){
      const hide=new Set(recipe.hideBase);
      const hideNamed=nodePart=>{
        if(hide.has(nodePart.name))nodePart.enabled=false;
        for(const child of nodePart.children||[])hideNamed(child);
      };
      if(hide.size)hideNamed(node);
      for(const part of recipe.parts){
        if(!variantMaterials.has(part.color))
          variantMaterials.set(part.color,mat(part.color));
        const mesh=primitive(part.kind,'SKU '+recipe.modelKey+' '+part.name,
          part.x,part.y,part.z,part.sx,part.sy,part.sz,
          variantMaterials.get(part.color),node);
        if(part.rotation)mesh.setLocalEulerAngles(...part.rotation);
      }
    }
    applyItemAppearance(node,itemDefinitionId);
  };
  // DISH-R1 porcelain: fixed 32-plate renderer pool for the entire scene.
  // No plate is allocated by simulation ticks, saves or bought item clones.
  const dishPorcelain=mat('#eee1ca'),dishLeftovers=mat('#aa7958');
  const materialMode=new URLSearchParams(location.search).get('materials');
  const starterFloorMaterial=materialMode==='legacy'?M.floor:mat('#e4cdb4');
  const interiorMaterials=createInteriorMaterialPack({pc,device:app.graphicsDevice,
    materials:M,starterFloor:starterFloorMaterial,porcelain:dishPorcelain,enabled:materialMode!=='legacy'});
  if(materialMode==='qa')window.__LifeSimInteriorMaterials=()=>interiorMaterials;
  const dirtyDishNodes=Array.from({length:DISH_VISUAL_CAP},(_,i)=>{
    const plate=new pc.Entity('DISH-R1 porcelain '+i);
    const rim=new pc.Entity('DISH-R1 ceramic rim '+i);
    rim.addComponent('render',{type:'cylinder',material:dishPorcelain});
    rim.setLocalScale(.25,.025,.25);
    plate.addChild(rim);
    const stain=new pc.Entity('DISH-R1 leftovers '+i);
    stain.addComponent('render',{type:'sphere',material:dishLeftovers});
    stain.setLocalScale(.10,.010,.085);
    stain.setLocalPosition(.026,.017,-.008);
    plate.addChild(stain);
    app.root.addChild(plate);plate.enabled=false;
    return plate;
  });
  // QA-only immutable-size pool probe. This is not simulation state.
  if(new URLSearchParams(location.search).get('dish-r1')==='qa')
    window.__LifeSimDishStats=()=>({
      canonical:game.kitchen?.dirtyDishes??0,
      visible:dirtyDishNodes.filter(node=>node.enabled).length,
      poolSize:dirtyDishNodes.length
    });
  const decorNodes=new Map();
  const storageReachPreview=createStorageReachPreview(pc,{measure:furnitureVisualMode==='qa'});
  const storageRigFor=id=>id==='alex'?meshyAlex.storageRig:id==='mira'?meshyMira.storageRig:a5World?.storageRig?.(id);
  const storageGraspProfile=(id,action)=>{
    if(!storageReachPreview.allowsSourcePose(id))return null;
    if(action?.phase!=='using'||!['dresser','wardrobe'].includes(action.id))return null;
    const item=resolveActionFurniture(game.world,action.id,action.targetInstanceId);
    const profile=item&&meshyFurnitureSpec(item.itemDefinitionId)?.articulation;
    return profile?.parts.some(p=>p.handles?.some(h=>h.status==='grasp-preview'||h.status==='grasp-qualified'))?profile:null;
  };
  if(furnitureVisualMode==='qa'){
    window.__LifeSimStorageContactQA=id=>meshyFurniture.fixtureContactFrame(decorNodes.get(id));
    window.__LifeSimStorageReachQA=id=>storageReachPreview.receipt(id);
    window.__LifeSimStorageTimingsQA=reset=>storageReachPreview.timings(reset);
    window.__LifeSimStorageBonesQA=id=>storageReachPreview.observe(storageRigFor(id));
  }
  if(furnitureVisualMode==='qa')window.__LifeSimFurnitureVisualQA=()=>Object.fromEntries(
    [...decorNodes].map(([id,node])=>[id,meshyFurniture.presentationStatus(node)]).filter(([,state])=>state));
  if(typeof window!=='undefined'&&window.location?.search?.includes('fandom-r2-b=qa'))
    window.__LifeSimFanDecorStats=()=>game.world.furniture.instances
      .filter(i=>['fanflag','fanstand'].includes(i.prefabId)&&i.location==='home')
      .map(item=>{
        const node=decorNodes.get(item.instanceId);let meshes=0;
        const walk=entity=>{if(!entity)return;
          meshes+=(entity.render?.meshInstances?.length||0);
          for(const child of entity.children||[])walk(child);
        };
        walk(node);
        return {instanceId:item.instanceId,sku:item.itemDefinitionId,
          meshes,visible:!!node?.enabled};
      });
  // H5c: cache the 78 theme stroke entities per easel for Safari performance.
  const easelPaint=new WeakMap();
  const decorTemplates=new Map();
  const f4eOriginalPositions=new WeakMap();
  // H5: bounded brush compositions come from the testable data-only catalog.
  // Meshes are created once per bought easel; only visibility changes.
  let decorDrawing=null;
  let refreshSofaSeat=()=>{};
  const withDecor=(prefabId,render)=>{
    const origin=furnitureRenderOrigin(prefabId);
    if(!origin)throw new Error('Unknown furniture renderer origin: '+prefabId);
    const templateOnly=origin.location==='template';
    const current=templateOnly?origin:
      game.world.furniture.instances.find(i=>i.instanceId===origin.instanceId)||
      {...origin,location:'storage'};
    const node=new pc.Entity('F1 furniture / '+origin.instanceId);
    app.root.addChild(node);
    node.setPosition(current.x,0,current.z);
    node.setEulerAngles(0,-current.yaw,0);
    // Hidden purchased-item templates must never become owned world fixtures.
    if(!templateOnly)decorNodes.set(origin.instanceId,node);
    decorTemplates.set(prefabId,node);
    node.enabled=!templateOnly&&current.location==='home';
    const previous=decorDrawing;
    decorDrawing={origin,node};
    try{render();}finally{decorDrawing=previous;}
    // The original room uses saved starter instance IDs, not purchased SKU IDs.
    // Attach only when the real starter exists; keep gameplay scene roots intact.
    // A future purchase must clone authored (and fully enabled) parts even
    // if the starter GLB has already loaded or its sleeper has unfolded a quilt.
    if(!templateOnly&&meshyStarterFurnitureSku(prefabId))
      decorTemplates.set(prefabId,node.clone());
    if(!templateOnly)
      meshyFurniture.attach(node,meshyStarterFurnitureSku(prefabId));
  };
  let supportDisplayWorld=null;
  const updateDecorNodes=(previewId=null,previewPose=null)=>{
    const items=game.world.furniture.instances;
    const supportView=previewId&&previewPose
      ?furnitureSupportModel.preview(game.world.furniture,previewId,previewPose)
      :furnitureSupportModel.resolve(game.world.furniture);
    supportDisplayWorld=supportView.ok?supportView.world:game.world.furniture;
    const visibleItems=new Map(supportDisplayWorld.instances.map(i=>[i.instanceId,i]));
    for(const item of items){
      if(decorNodes.has(item.instanceId))continue;
      const template=decorTemplates.get(item.prefabId);
      if(!template||!MARKET_OFFERS.some(s=>s.prefabId===item.prefabId))continue;
      const node=template.clone();
      node.name='F2 purchased / '+item.instanceId;
      applySkuModel(node,item.itemDefinitionId||
        PROCEDURAL_DEFAULT_SKU[item.prefabId]);
      if(item.prefabId==='easel'){
        const canvas=primitive('box','H5 paint surface',0,1.37,-.166,.76,.96,.01,M.cream,node);
        markFurnitureOverlay(canvas,'paint-canvas');
        canvas.enabled=false;
        easelPaint.set(node,createPaintSurface(pc,app.graphicsDevice,canvas));
      }
      // F4E: each bought lamp has a real world-space light source and a
      // tiny emissive bulb. Parent it to the persistent instance node, so
      // rotating/storing/moving the furniture cannot leave orphan lights.
      if(item.prefabId==='floorlamp'){
        const light=new pc.Entity('F4E lamp light');
        const arc=furnitureProduct(item.itemDefinitionId)?.modelKey==='floorlamp.arc';
        light.setLocalPosition(arc ? .48 : 0,arc ? 1.23 : 1.48,0);
        light.addComponent('light',{type:'omni',
          color:new pc.Color(1,.80,.54),intensity:.75,range:4.6,
          castShadows:false});
        const glow=new pc.Entity('F4E lamp bulb');
        glow.addComponent('render',{type:'sphere',
          material:mat('#ffdb94',{emissive:1.1})});
        glow.setLocalScale(.20,.16,.20);
        light.addChild(glow);node.addChild(markFurnitureOverlay(light));
        light.light.enabled=false;glow.enabled=false;
      }
      // C3: one cached, shadow-free warm light per actual mounted paid fixture.
      if(MOUNTED_LIGHTS[item.itemDefinitionId]){
        const light=new pc.Entity('C3 mounted lamp light');
        light.setLocalPosition(0,-.24,item.prefabId==='walllight' ? -.24 : 0);
        light.addComponent('light',{type:'omni',color:new pc.Color(1,.84,.61),
          intensity:item.prefabId==='walllight'?.70:.91,
          range:item.prefabId==='walllight'?3.1:4.2,castShadows:false});
        const bulb=new pc.Entity('C3 mounted bulb');
        bulb.addComponent('render',{type:'sphere',material:mat('#fff4d0',{emissive:1.1})});
        bulb.setLocalScale(.11,.11,.11);
        light.addChild(bulb);node.addChild(markFurnitureOverlay(light));
        if(item.itemDefinitionId==='sconce.leaf'){
          const second=bulb.clone();second.name='C3 mounted bulb second';
          light.addChild(second);second.enabled=false;
        }
        light.light.enabled=false;bulb.enabled=false;
      }
      // F4G cookware is attached to the specific purchased appliance, never to the room.
      if(item.prefabId==='stove'){
        const pot=new pc.Entity('F4G cooking pot');
        pot.addComponent('render',{type:'cylinder',material:mat('#796f68')});
        pot.setLocalPosition(0,1.075,-.09);
        pot.setLocalScale(.51,.18,.47);node.addChild(markFurnitureOverlay(pot));pot.enabled=false;
        if(hasFittedCookware(item.itemDefinitionId)&&furnitureVisualMode!=='legacy')attachCopperPot(pc,app,node,pot,markFurnitureOverlay);
        for(let i=0;i<3;i++){
          const steam=new pc.Entity('F4G cooking steam '+i);
          steam.addComponent('render',{type:'sphere',material:mat('#e8f4ee',{opacity:.50})});
          steam.setLocalScale(.09+i*.025,.18+i*.02,.09+i*.025);
          steam.setLocalPosition((i-1)*.12,1.32+i*.13,-.10);
          node.addChild(markFurnitureOverlay(steam));steam.enabled=false;
        }
        const spoon=new pc.Entity('F4G stirring spoon');
        spoon.addComponent('render',{type:'box',material:mat('#bd8b54')});
        spoon.setLocalScale(.035,.40,.04);spoon.setLocalPosition(.14,1.27,-.05);
        node.addChild(markFurnitureOverlay(spoon));spoon.enabled=false;
      }
      if(item.prefabId==='prep'){
        if(hasFittedPrep(item.itemDefinitionId)&&furnitureVisualMode!=='legacy')attachPrepBoard(pc,app,node,markFurnitureOverlay);
        const chopped=new pc.Entity('F4G chopped ingredients');
        chopped.addComponent('render',{type:'sphere',material:mat('#91ae67')});
        chopped.setLocalScale(.36,.095,.25);
        if(hasFittedPrep(item.itemDefinitionId))chopped.setLocalPosition(-.17,.9925,-.27);else chopped.setLocalPosition(-.17,1.0,-.12);
        node.addChild(markFurnitureOverlay(chopped));chopped.enabled=false;
        if(hasFittedPrep(item.itemDefinitionId)&&furnitureVisualMode!=='legacy')attachPrepIngredients(pc,app,node,chopped,markFurnitureOverlay);
        const prepBowl=new pc.Entity('F4G prep bowl');
        prepBowl.addComponent('render',{type:'cylinder',material:mat('#e6dfcb')});
        prepBowl.setLocalScale(.27,.10,.27);
        if(hasFittedPrep(item.itemDefinitionId))prepBowl.setLocalPosition(.26,.995,-.21);else prepBowl.setLocalPosition(.26,1.035,-.21);
        node.addChild(markFurnitureOverlay(prepBowl));prepBowl.enabled=false;
        if(hasFittedPrep(item.itemDefinitionId)&&furnitureVisualMode!=='legacy')attachPrepBowl(pc,app,node,prepBowl,markFurnitureOverlay);
      }
      if(item.prefabId==='mirror'){
        const glint=new pc.Entity('F4E mirror highlight');
        glint.addComponent('render',{type:'sphere',
          material:mat('#fff6d7',{emissive:.42,opacity:.55})});
        glint.setLocalPosition(0,1.36,-.16);
        glint.setLocalScale(.13,.32,.026);
        node.addChild(markFurnitureOverlay(glint));glint.enabled=false;
      }
      app.root.addChild(node);
      meshyFurniture.attach(node,meshyFurnitureDisplaySku(item.itemDefinitionId)||
        item.itemDefinitionId||PROCEDURAL_DEFAULT_SKU[item.prefabId]);
      decorNodes.set(item.instanceId,node);
    }
    for(const [instanceId,node] of decorNodes){
      const item=items.find(i=>i.instanceId===instanceId);
      if(!item){
        if(instanceId.startsWith('shop-')){node.destroy();decorNodes.delete(instanceId);}
        else node.enabled=false;
        continue;
      }
      const current=visibleItems.get(instanceId)||item;
      const previewing=instanceId===previewId&&!!previewPose;
      node.enabled=current.location==='home'||previewing;
      if(!node.enabled)continue;
      const pose=supportView.ok?supportView.poses.get(instanceId):(previewing?previewPose:item);
      if(isWindowPanel(item.itemDefinitionId)){
        const q=previewing?quoteWindowMount(game.world.construction,game.world.furniture,item.itemDefinitionId,pose,item.instanceId):null;
        const windowPose=previewing?(q?.ok?q.pose:null):windowMountPose(game.world.construction,item.itemDefinitionId,item.mount);
        node.enabled=!!windowPose&&(previewing||windowMountVisible(windowPose,constructionWallMode));
        if(windowPose){node.setPosition(windowPose.x,windowPose.y,windowPose.z);node.setEulerAngles(0,-windowPose.yaw,0);}
        continue;
      }
      // A stored object is visible only as a transient ghost; no saved
      // location, instanceId or mounted-light anchor is changed here.
      const mount=previewing&&MOUNTED_LIGHTS[item.itemDefinitionId]
        ?mountedAnchorAt(game.world.construction,item.itemDefinitionId,pose.x,pose.z):null;
      const mounted=MOUNTED_LIGHTS[item.itemDefinitionId]
        ?lightingMountPose(game.world.construction,item.itemDefinitionId,
          previewing?mount:item.mount):null;
      // Invalid preview pose never teleports back to the saved wall mount.
      // A missing anchor is displayed at the finger-selected draft pose.
      node.setPosition(mounted?.x??pose.x,mounted?.y??pose.y??0,mounted?.z??pose.z);
      node.setEulerAngles(0,-(mounted?.yaw??pose.yaw),0);
    }
    refreshSofaSeat();
    refreshSupportVisibility();
  };
  refreshSupportVisibility=()=>{
    const world=supportDisplayWorld||game.world.furniture;
    for(const item of world.instances){
      if(!item.support)continue;
      const node=decorNodes.get(item.instanceId);if(!node)continue;
      node.enabled=item.location==='home'&&[...supportAncestors(world,item.instanceId)].every(id=>{
        const parent=decorNodes.get(id);return !!parent&&meshyFurniture.hasModel(parent);
      });
    }
  };
  const primitive = (type,name,x,y,z,sx,sy,sz,material,parent=app.root) => {
    const entity = new pc.Entity(name);
    entity.addComponent('render',{ type, material,...(experimentalWorldShadows&&material.opacity<1?{castShadows:false}:{}) });
    // Authored world-space geometry is converted once to a stable prefab-local
    // scene transform. Existing animation roots remain unchanged and fixed.
    const grouped=decorDrawing&&parent===app.root;
    entity.setLocalPosition(grouped?x-decorDrawing.origin.x:x,y,
      grouped?z-decorDrawing.origin.z:z);
    entity.setLocalScale(sx,sy,sz);
    (grouped?decorDrawing.node:parent).addChild(entity);
    return entity;
  };
  const box = (...args) => primitive('box', ...args);
  const ball = (...args) => primitive('sphere', ...args);
  const cylinder = (...args) => primitive('cylinder', ...args);
  // H5a: each completed work is its OWN persistently identified 3D object,
  // independent from the temporary paint preview and purchased easel node.
  // H5b will transfer these IDs to inventory/walls without recreating art.
  const artworkNodes=new Map();
  const allArtwork=()=>residentIdsForSimulation(game).flatMap(id=>getActor(game,id)?.createdWorks||[])
    .filter(work=>work.kind==='artwork'&&['studio','wall'].includes(work.location))
    .sort((a,b)=>a.createdAt-b.createdAt||a.id.localeCompare(b.id));
  const updateArtworkNodes=()=>{
    const works=allArtwork(),keep=new Set(works.map(w=>w.id));
    for(const [id,node] of artworkNodes)if(!keep.has(id)){
      node.destroy();artworkNodes.delete(id);
    }
    for(const [index,work] of works.entries()){
      const source=game.world.furniture.instances.find(i=>
        i.instanceId===work.easelInstanceId&&i.prefabId==='easel');
      const origin=work.origin||(source?{x:source.x,z:source.z,yaw:source.yaw}:null);
      const position=artworkDisplayPose(work,index,origin,game.world.construction);
      if(!position)continue;
      let node=artworkNodes.get(work.id);
      if(!node){
        node=new pc.Entity('H5a artwork / '+work.id);
        app.root.addChild(node);
        const frame=mat('#916e53'),paper=mat('#f6eacb');
        primitive('box','H5a finished framed canvas',0,.79,0,
          .70,.86,.062,frame,node);
        primitive('box','H5a finished painting support',0,.79,-.037,
          .61,.76,.018,paper,node);
        if(work.renderVersion===1){
          const surface=primitive('box','Finished painted linen',0,.79,-.052,
            .60,.75,.009,M.cream,node);
          createPaintSurface(pc,app.graphicsDevice,surface)(work.contentId,work.seed,6);
        }else{
          // First-generation saves keep their original, unseeded compositions.
          const parts=PAINT_COMPOSITION_SHAPES[work.contentId]||[];
          parts.forEach(([kind,x,y,sx,sy,colorIndex],i)=>{
            primitive(kind,'H5a preserved brush stroke '+i,x*.73,
              .79+(y-1.37)*.73,-.050-i*.0008,sx*.73,sy*.73,.008,
              mat(PAINT_SUBJECTS[work.contentId].palette[colorIndex]),node);
          });
        }
        // Frame is a standalone leaning panel, not an easel texture.
        primitive('box','H5a frame foot',0,.31,.10,.63,.10,.12,frame,node);
        artworkNodes.set(work.id,node);
      }
      // Mount on the visible room-side of the back wall; no studio floor foot.
      node.setPosition(position.x,position.wall?position.y-.79:0,position.z);
      node.setEulerAngles(0,-position.yaw,0);
      const foot=node.findByName('H5a frame foot');
      if(foot)foot.enabled=!position.wall;
    }
  };

  // Each furniture part registers its ACTUAL authored geometry, not a hardcoded
  // circle around a label. Future furniture needs only use the same wrapper.
  const hitVolumes=[];
  const registerHitVolume=(id,kind,x,y,z,sx,sy,sz)=>{
    const pad=.035;
    hitVolumes.push({kind,id,
      fixtureType:decorDrawing?.origin.prefabId||null,
      bounds:{
      min:{x:x-sx/2-pad,y:y-sy/2-pad,z:z-sz/2-pad},
      max:{x:x+sx/2+pad,y:y+sy/2+pad,z:z+sz/2+pad}
    }});
  };
  const touchBox=(id,name,x,y,z,sx,sy,sz,material)=>{
    const visual=box(name,x,y,z,sx,sy,sz,material);
    registerHitVolume(id,'object',x,y,z,sx,sy,sz);
    return visual;
  };
  const blockerBox=(name,x,y,z,sx,sy,sz,material)=>{
    const visual=box(name,x,y,z,sx,sy,sz,material);
    registerHitVolume(name,'blocker',x,y,z,sx,sy,sz);
    return visual;
  };

  // Room platform: visible cutaway walls, planks, and sunlight accents.
  // F4D: double the navigable area eastward; never move legacy furnishings.
  // Old floor starts at x=-5; the new wing ends at x=14.25.  box('foundation',4.65,-0.28,0,19.8,.47,9.2,M.edge);
  const starterFloorSurface=box('floor',4.625,-0.032,0,19.25,.12,8.65,interiorMaterials.enabled?starterFloorMaterial:M.floor);
  for (let i=0;i<19;i++) box('floor plank',-4.45+i*.99,.034,0,.021,.008,8.6,M.line);

  const starterBackDecor=new pc.Entity('Starter back-wall art anchor');
  const starterLeftDecor=new pc.Entity('Starter left-wall shelf anchor');
  app.root.addChild(starterBackDecor);app.root.addChild(starterLeftDecor);
  const legacyWallNodes=[
    box('back wall',4.625,1.40,-4.34,19.27,2.9,.16,M.wall),
    box('left wall',-4.97,1.40,0,.16,2.9,8.65,M.wall2),
    box('back top trim',4.625,2.91,-4.30,19.35,.13,.2,M.trim),
    box('left top trim',-4.96,2.91,0,.20,.13,8.68,M.trim)
  ];
  const starterBackWindowNodes=[];
  const starterBackWindowCovered=state=>{
    const impacted=new Set([
      ...constructionOpeningEdgeIds(state),...(state.starterRemoved||[])
    ]);
    return starterShellSegments(state).some(w=>w.starterSide==='north'&&
      impacted.has(w.id)&&w.i*.5<-1.14&&(w.i+1)*.5>-3.22);
  };
  const legacySkirts=[
    box('baseboard back',4.625,.16,-4.19,19.25,.18,.13,M.trim),
    box('baseboard left',-4.83,.16,0,.13,.18,8.5,M.trim)
  ];
  // F5-A render adapter: construction data is authoritative; no gameplay geometry in PlayCanvas.
  let constructionWallMode='cut',renderedConstruction=null,renderedWallMode='',
    ceilingPreview=false,roofPreview=false,renderedRoofPreview=false;
  const constructionNodes=[],roofMeshes=[];
  // Hinges are renderer-only; the navigation graph always uses the authoritative
  // physical opening. A nearby resident gently swings a real panel open.
  const automaticDoors=[];
  const lotGround=box('LOT-A lawn',7,-.59,0,32,.12,24,mat('#8fb78b'));
  lotGround.enabled=true;
  const poolVisual=createPoolVisual({pc,app,mat,box,lotGround,fixtureModels:new URLSearchParams(location.search).get('pool-fixtures')!=='legacy'&&new URLSearchParams(location.search).get('furniture')!=='legacy'});
  poolVisual.sync(game.world?.outdoors);
  if(new URLSearchParams(location.search).get('pool')==='qa')
    window.__LifeSimPoolVisualStats=()=>poolVisual.stats();
  // B1: four *combined* meshes, not one entity per cell. Even the full
  // 1536-cell override limit produces at most four draw-call groups.
  const outdoorPaintMaterials={
    stone:mat('#aaa99b'),gravel:mat('#c1b6a0'),
    soil:mat('#80694e'),flowers:mat('#9875a7')
  };
  const outdoorPaintNodes=[],outdoorPaintMeshes=[];
  const renderOutdoorGround=()=>{
    for(const n of outdoorPaintNodes.splice(0))n.destroy();
    for(const m of outdoorPaintMeshes.splice(0))m.destroy();
    const groups=new Map();
    for(const entry of game.world?.outdoors?.ground||[]){
      if(!outdoorPaintMaterials[entry.kind]||!Number.isInteger(entry.cell)||
         entry.cell<0||entry.cell>=3072)continue;
      let group=groups.get(entry.kind);
      if(!group){group={vertices:[],normals:[],indices:[]};groups.set(entry.kind,group);}
      const i=entry.cell%OUTDOOR_GRID_WIDTH,j=Math.floor(entry.cell/OUTDOOR_GRID_WIDTH);
      const x=-9+i*.5,z=-12+j*.5,y=-.521,base=group.vertices.length/3;
      group.vertices.push(x,y,z,x+.5,y,z,x+.5,y,z+.5,x,y,z+.5);
      for(let k=0;k<4;k++)group.normals.push(0,1,0);
      group.indices.push(base,base+2,base+1,base,base+3,base+2);
    }
    for(const [kind,group] of groups){
      const mesh=new pc.Mesh(app.graphicsDevice);
      mesh.setPositions(group.vertices);mesh.setNormals(group.normals);
      mesh.setIndices(group.indices);mesh.update();
      const node=new pc.Entity('LOT-B1 ground '+kind);
      node.addComponent('render',{meshInstances:[
        new pc.MeshInstance(mesh,outdoorPaintMaterials[kind])
      ]});
      app.root.addChild(node);outdoorPaintMeshes.push(mesh);outdoorPaintNodes.push(node);
    }
  };
  renderOutdoorGround();
  // LOT-B2: original low-poly plants and boundaries, grouped under one node
  // per owned instance. Only the 96-item bounded save controls these meshes.
  const outdoorFeatureNodes=[],outdoorLightNodes=[],grillAnimated=[];
  const vegetationMode=new URLSearchParams(window.location.search).get('vegetation');
  const vegetation=createOutdoorVegetationVisual({pc,app,enabled:furnitureVisualMode!=='legacy'&&vegetationMode!=='legacy',instancing:vegetationMode!=='unbatched'});
  if(furnitureVisualMode==='qa'){window.__LifeSimVegetationStats=vegetation.stats;window.__LifeSimVegetationInstancing=vegetation.setInstancing;}
  const gardenVisual=createGardenVisual({pc,app,enabled:furnitureVisualMode!=='legacy'&&new URLSearchParams(location.search).get('garden')!=='legacy'});
  if(furnitureVisualMode==='qa'){
    window.__LifeSimGardenStats=gardenVisual.stats;
    window.__LifeSimGardenSessionQA=()=>({minutes:game.minutes,paused:game.paused,
      actors:Object.fromEntries(['alex','mira'].map(id=>{const a=getActor(game,id);return [id,{position:{...a.position},action:a.action?{...a.action}:null,event:a.event}];})),
      gardens:structuredClone(game.world.outdoors.gardens||{}),credits:game.shop.credits,herbs:game.kitchen.pantry.herbs});
  }
  const outdoorFurnitureVisual=createOutdoorFurnitureVisual({pc,app,enabled:furnitureVisualMode!=='legacy'&&new URLSearchParams(location.search).get('outdoor-furniture')!=='legacy'});
  if(furnitureVisualMode==='qa')window.__LifeSimOutdoorFurnitureStats=outdoorFurnitureVisual.stats;
  let currentOutdoorDaylight=null;
  const syncOutdoorLights=daylight=>{
    const brightness=outdoorLightFactor(daylight);
    outdoorFurnitureVisual.setBrightness(brightness);
    for(const light of outdoorLightNodes)
      light.light.intensity=brightness*(light.name.includes('standing')?1.75:1.15);
  };
  let gardenStageSignature='';
  const currentGardenStageSignature=()=>game.world.outdoors?.features
    ?.filter(f=>isGardenItem(f.itemId))
    .map(f=>{const state=gardenView(game.world.outdoors,f.instanceId,game.minutes);
      return f.instanceId+':'+(state?.stage??0)+':'+Number((state?.waterRemaining??0)>0)+':'+Number(state?.harvestedAt!==null&&state?.harvestedAt!==undefined);})
    .join('|')||'';
  const outdoorFeatureMaterials={
    bark:mat('#917256'),leaf:mat('#4d8960'),lightLeaf:mat('#7cac69'),
    darkLeaf:mat('#437956'),pink:mat('#dc9aa7'),white:mat('#f6eee0'),
    yellow:mat('#e9c767'),purple:mat('#8f77b6'),
    wood:mat('#af8967'),woodDark:mat('#846e54'),soil:mat('#6e8761'),
    gardenSoil:mat('#6b4e3d'),wetSoil:mat('#544536'),
    drySoil:mat('#9a7252'),orange:mat('#e5a352'),blue:mat('#7197d8'),
    metal:mat('#606975'),metalLight:mat('#aebbc7'),coal:mat('#2b3035'),
    ember:mat('#d56f40'),meat:mat('#995d43'),chicken:mat('#dbac73')
  };
  // One visual factory for committed and unsaved placements. A candidate
  // never owns simulation state, emitter budget or active cooking overlays.
  const outdoorNodesById=new Map();
  let outdoorFeaturePreview=null;
  const createOutdoorFeatureNode=(item,{preview=false}={})=>{
      const def=OUTDOOR_CATALOG[item.itemId];
      if(!def||!['tree','shrub','flower','fence','furniture','light','garden'].includes(def.category))return null;
      const node=new pc.Entity(preview?'PF-12 outdoor placement '+item.itemId:'LOT-B2 '+item.instanceId+' '+item.itemId);
      node.setLocalPosition(item.x,-.53,item.z);
      node.setLocalEulerAngles(0,-item.yaw,0);
      app.root.addChild(node);
      let grillOverlay=[];
      const part=(shape,name,x,y,z,sx,sy,sz,color)=>
        primitive(shape,name,x,y,z,sx,sy,sz,outdoorFeatureMaterials[color],node);
      if(def.category==='garden'){
        const gardenState=gardenView(game.world.outdoors,item.instanceId,game.minutes);
        const stage=gardenState?.stage??0;
        const herb=item.itemId.startsWith('garden.herb');
        const flowerColor=item.itemId.includes('calendula')?'orange':'blue';
        part('box','garden timber frame',0,.105,0,1.00,.21,1.00,'woodDark');
        part('box','garden rich soil',0,.225,0,.86,.05,.86,
          gardenState?.waterRemaining>0?'wetSoil':'drySoil');
        const spots=[[-.25,-.24],[.24,-.23],[-.22,.23],[.23,.23]];
        if(stage===0)for(const [x,z] of spots)
          part('sphere','sown seed mound',x,.255,z,.16,.05,.16,'soil');
        if(stage>0)for(const [k,[x,z]] of spots.entries()){
          const height=stage===1?.22:stage===2?.51:herb?.72:.66;
          const harvested=herb&&gardenState?.harvestedAt!==null&&gardenState?.harvestedAt!==undefined;
          part('cylinder','green garden stem',x,.26+height/2,z,.055,height,.055,'darkLeaf');
          part('sphere','garden leaves',x-.07,.34+height*.53,z,harvested?.14:.22,
            stage===1?.14:harvested?.15:.29,harvested?.13:.21,k%2?'leaf':'lightLeaf');
          if(stage>=2&&!harvested)part('sphere','upper leaves',x+.09,.24+height,z,
            herb?.24:.18,herb?.18:.17,herb?.22:.17,'lightLeaf');
          if(stage===3&&!herb){
            part('sphere','blossom petals',x,.37+height,z,.28,.16,.28,flowerColor);
            part('sphere','flower center',x,.47+height,z,.10,.07,.10,'yellow');
          }
          if(stage===3&&herb&&!harvested)part('sphere','mature herb tips',x,.37+height,z,
            .19,.10,.19,'lightLeaf');
        }
      }else if(def.category==='tree'){
        const scale=item.itemId==='tree.tall'?1.30:item.itemId==='tree.broad'?1.12:1;
        part('cylinder','trunk',0,.70*scale,0,.28,1.40*scale,.28,'bark');
        part('sphere','canopy',0,1.65*scale,0,def.width*1.08,.94*scale,def.depth*1.08,'leaf');
        if(item.itemId!=='tree.tall'){
          part('sphere','canopy east',.38,1.43*scale,-.14,.72,.72,.72,'lightLeaf');
          part('sphere','canopy west',-.37,1.48*scale,.20,.64,.68,.66,'darkLeaf');
        }
      }else if(def.category==='shrub'){
        const flowering=item.itemId==='shrub.flowering';
        part('sphere','bush',0,.43,0,def.width*1.1,.74,def.depth*1.10,flowering?'lightLeaf':'leaf');
        if(item.itemId==='shrub.broad')part('sphere','bush side',.34,.36,-.18,.7,.57,.67,'darkLeaf');
        if(flowering)for(const [x,z] of [[-.24,0],[.22,.18],[.04,-.28]])
          part('sphere','blossom',x,.77,z,.18,.15,.18,'pink');
      }else if(def.category==='flower'){
        const color=item.itemId==='flower.lavender'?'purple':
          item.itemId==='flower.tulip'?'pink':'white';
        for(const [x,z] of [[-.16,-.12],[.17,.10],[0,.19]]){
          part('cylinder','stem',x,.18,z,.035,.36,.035,'soil');
          part('sphere','petals',x,.39,z,.16,.15,.16,color);
          if(item.itemId==='flower.daisy')
            part('sphere','heart',x,.48,z,.055,.06,.055,'yellow');
        }
      }else if(item.itemId==='garden.bench'){
        for(const x of [-.57,.57])
          for(const z of [-.20,.20])
            part('box','bench leg',x,.30,z,.12,.60,.12,'woodDark');
        for(const z of [-.23,0,.23])
          part('box','bench slat',0,.59,z,1.50,.10,.17,'wood');
        part('box','bench back',0,.91,.25,1.50,.53,.11,'wood');
      }else if(item.itemId==='garden.grill'){
        // Independent lightweight game geometry: iron frame, grate, coals,
        // handle and three visible skewers. No particle texture or sound.
        for(const x of [-.48,.48])for(const z of [-.28,.28])
          part('cylinder','grill leg',x,.36,z,.09,.72,.09,'metal');
        part('box','firebox',0,.72,0,1.22,.36,.82,'metal');
        part('box','charcoal bed',0,.91,0,1.08,.07,.68,'coal');
        for(const x of [-.35,0,.35])for(const z of [-.16,.16])
          part('sphere','warm ember',x,.965,z,.14,.06,.12,'ember');
        for(let x=-.48;x<=.49;x+=.12)
          part('box','grill grate rod',x,1.025,0,.027,.025,.74,'metalLight');
        for(const z of [-.30,.30])
          part('box','grill grate rail',0,1.038,z,1.19,.035,.04,'metal');
        part('cylinder','grill side handle',.71,.84,0,.08,.22,.08,'metalLight');
        const skewers=[],foodPieces=[];
        for(const z of [-.18,0,.18]){
          const pivot=new pc.Entity('GRILL-R1 animated skewer');
          pivot.setLocalPosition(0,1.115,z);node.addChild(pivot);
          primitive('box','grill skewer rod',0,0,0,1.20,.035,.035,
            outdoorFeatureMaterials.metalLight,pivot);
          for(const x of [-.29,0,.29]){
            const food=primitive('box','grill food piece',x,.055,0,.20,.14,.17,
              outdoorFeatureMaterials[z===0?'chicken':'meat'],pivot);
            food.enabled=false;foodPieces.push(food);
          }
          skewers.push(pivot);
        }
        grillOverlay=skewers;
        if(!preview)grillAnimated.push({instanceId:item.instanceId,skewers,foodPieces});
      }else if(item.itemId==='garden.table'){
        part('cylinder','table stand',0,.43,0,.20,.80,.20,'woodDark');
        part('cylinder','garden tabletop',0,.86,0,1.06,.11,1.06,'wood');
        for(const x of [-.33,.33])for(const z of [-.33,.33])
          part('box','table leg',x,.43,z,.09,.80,.09,'woodDark');
      }else if(def.category==='light'){
        const tall=item.itemId==='light.standing';
        const height=tall?2.35:1.06;
        part('cylinder','light pole',0,height/2,0,.13,height,.13,'woodDark');
        part('box','light body',0,height,0,tall?.43:.34,tall?.45:.35,tall?.43:.34,'wood');
        part('sphere','light lens',0,height+.02,0,tall?.30:.24,.24,tall?.30:.24,'yellow');
        part('box','light cap',0,height+.27,0,tall?.51:.39,.09,tall?.51:.39,'woodDark');
        // Real omni emitter, not a glowing sprite. Fully removed with the
        // owned fixture, capped at 8 and never allowed to cast shadow maps.
        if(!preview&&outdoorLightNodes.length<OUTDOOR_LIGHT_LIMIT){
          const glow=new pc.Entity('LOT-B3 '+item.itemId+' emitter');
          glow.addComponent('light',{type:'omni',
            color:new pc.Color(1,.78,.51),intensity:0,
            range:tall?7.2:5.2,castShadows:false});
          glow.setLocalPosition(0,height+.09,0);
          node.addChild(glow);
          outdoorLightNodes.push(glow);
        }
      }else if(item.itemId==='fence.wood'){
        for(const x of [-.20,.20])
          part('box','fence post',x,.44,0,.09,.88,.10,'woodDark');
        for(const y of [.30,.63])
          part('box','fence rail',0,y,0,.51,.095,.09,'wood');
      }else{
        part('box','hedge base',0,.23,0,.49,.20,.24,'bark');
        for(const x of [-.17,.05,.20])
          part('sphere','hedge foliage',x,.55,0,.31,.63,.44,'darkLeaf');
      }
      if(def.category==='garden')gardenVisual.attach(node,item.itemId,gardenView(game.world.outdoors,item.instanceId,game.minutes));
      vegetation.attach(node,item.itemId);
      // The static grill never owns the existing articulated skewer/food overlay.
      outdoorFurnitureVisual.attach(node,item.itemId,grillOverlay);
      return node;
  };
  const setOutdoorVisualPose=(node,pose)=>{
    node.setLocalPosition(pose.x,-.53,pose.z);
    node.setLocalEulerAngles(0,-pose.yaw,0);
    vegetation.invalidateTransforms(node);
  };
  const clearOutdoorFeaturePreview=()=>{
    const staged=outdoorFeaturePreview;
    outdoorFeaturePreview=null;
    if(!staged)return;
    if(staged.owned)setOutdoorVisualPose(staged.node,staged.original);
    else{staged.node.destroy();if(staged.vegetation)vegetation.invalidateTransforms();}
  };
  const syncOutdoorFeaturePreview=(item,pose,owned)=>{
    const key=owned?item.instanceId:'new:'+item.itemId;
    if(outdoorFeaturePreview?.key!==key){
      clearOutdoorFeaturePreview();
      const node=owned?outdoorNodesById.get(item.instanceId):
        createOutdoorFeatureNode({...item,...pose},{preview:true});
      if(!node)return;
      outdoorFeaturePreview={key,node,owned,vegetation:['tree','shrub','flower'].includes(OUTDOOR_CATALOG[item.itemId]?.category),original:{x:item.x,z:item.z,yaw:item.yaw},pose:null};
    }
    const staged=outdoorFeaturePreview;
    if(staged.pose?.x===pose.x&&staged.pose?.z===pose.z&&staged.pose?.yaw===pose.yaw)return;
    setOutdoorVisualPose(staged.node,pose);
    staged.pose={...pose};
  };
  const renderOutdoorFeatures=()=>{
    clearOutdoorFeaturePreview();
    vegetation.clear();
    for(const node of outdoorFeatureNodes.splice(0))node.destroy();
    outdoorNodesById.clear();
    outdoorLightNodes.length=0;grillAnimated.length=0;
    for(const item of game.world?.outdoors?.features||[]){
      const node=createOutdoorFeatureNode(item);
      if(node){outdoorFeatureNodes.push(node);outdoorNodesById.set(item.instanceId,node);}
    }
    syncOutdoorLights(currentOutdoorDaylight);
    gardenStageSignature=currentGardenStageSignature();
  };
  renderOutdoorFeatures();
  const outdoorPaintMaterial=mat('#62b889',{opacity:.30});
  const outdoorPaintGhost=box('LOT-B1 paint preview',0,-.509,0,.5,.025,.5,
    outdoorPaintMaterial);
  outdoorPaintGhost.enabled=false;
  // PF-01: lighting-independent pool fill and opaque perimeter.
  // Reuse four strips; no per-cell entities or additional light sources.
  const poolMarkMaterial=(color,opacity)=>{
    const material=mat(color,opacity===undefined?{emissive:1}:{emissive:1,opacity});
    material.useLighting=false;
    material.update();
    return material;
  };
  const poolMarks={
    paint:{fill:poolMarkMaterial('#00a9ed',.62),edge:poolMarkMaterial('#baf8ff')},
    erase:{fill:poolMarkMaterial('#e26a10',.62),edge:poolMarkMaterial('#ffe5a0')}
  };
  const poolOutline=new pc.Entity('PF-01 pool preview outline');
  app.root.addChild(poolOutline);
  poolOutline.enabled=false;
  const poolEdges=Array.from({length:4},(_,i)=>
    box('PF-01 pool preview edge '+i,0,0,0,1,.025,1,poolMarks.paint.edge,poolOutline));
  for(const edge of poolEdges){edge.render.castShadows=false;edge.render.receiveShadows=false;}
  outdoorPaintGhost.render.castShadows=false;
  const buildGhost=box('F5 preview',0,.05,0,.2,.06,.2,mat('#438ac4',{opacity:.25}));
  buildGhost.enabled=false;
  const buildWallMarker=box('F5 selected wall',0,.32,0,.3,.62,.3,mat('#24c8bc',{opacity:.72}));
  buildWallMarker.enabled=false;
  const clearConstructionNodes=()=>{
    for(const node of constructionNodes)node.destroy();
    constructionNodes.length=0;automaticDoors.length=0;
    for(const mesh of roofMeshes)mesh.destroy();
    roofMeshes.length=0;
  };
  const buildBox=(name,x,y,z,sx,sy,sz,material)=>{
    const node=box(name,x,y,z,sx,sy,sz,material);
    constructionNodes.push(node);
    return node;
  };
  const buildFinishMaterials=new Map();
  const finishMaterial=id=>{
    if(!buildFinishMaterials.has(id)){
      const definition=id.startsWith('facade.')?BUILD_FACADE_FINISHES[id]:
        BUILD_FINISHES[id.startsWith('floor.')?'floor':id.startsWith('ceiling.')?'ceiling':'wall'][id];
      buildFinishMaterials.set(id,mat(definition.color));
    }
    return buildFinishMaterials.get(id);
  };
  // Renderer-only geometry; furniture, navigation and AI remain independent.
  const patternTrim=mat('#907966');
  const addWallPattern=(id,axis,center,line,span,face,offset)=>{
    const pattern=BUILD_FINISHES.wall[id]?.pattern;
    if(!pattern)return;
    const surface=line+(face==='a'?-1:1)*offset;
    const detail=(name,y,height,material)=>buildBox(name,
      axis==='h'?center:surface,y,axis==='v'?center:surface,
      axis==='h'?span:.027,height,axis==='v'?span:.027,material);
    if(pattern==='stripes'){
      for(const y of [.81,1.73,2.48])detail('F5-B.4 striped wallpaper',y,.034,patternTrim);
    }else if(pattern==='panels'){
      detail('F5-B.4 lower panelling',.64,1.18,finishMaterial('wall.sand'));
      detail('F5-B.4 panel cornice',1.26,.076,patternTrim);
    }
  };
  const roofPalette=new Map();
  // Exterior entrance platforms are traversable via the pure construction
  // footprint, yet never included in the indoor automatic roof footprint.
  const renderConstructionPorches=state=>{
    for(const porch of constructionPorches(state)){
      const r=porch.footprint,definition=BUILD_PORCH_FINISHES[porch.materialId];
      if(!r||!definition)continue;
      if(!buildFinishMaterials.has(porch.materialId))
        buildFinishMaterials.set(porch.materialId,mat(definition.color));
      const finish=buildFinishMaterials.get(porch.materialId),accent=M.trim;
      const x0=r.i0*.5,x1=r.i1*.5,z0=r.j0*.5,z1=r.j1*.5,
        x=(x0+x1)/2,z=(z0+z1)/2;
      const name='F5-C.2 porch '+porch.id;
      buildBox(name+' deck',x,-.125,z,x1-x0,.27,z1-z0,finish);
      const end=r.axis==='h'?(r.outward>0?z1:z0):(r.outward>0?x1:x0);
      const breadth=r.axis==='h'?x1-x0:z1-z0;
      for(let level=0;level<2;level++){
        const at=end+(level+.5)*r.outward*.30;
        buildBox(name+' stairs',r.axis==='h'?x:at,-.27-level*.14,
          r.axis==='h'?at:z,r.axis==='h'?breadth:.3,.14,
          r.axis==='v'?breadth:.3,finish);
      }
      const h=BUILD_WALL_HEIGHTS[state.wallHeightClass||'normal'].value;
      const doorway=r.axis==='h'?(r.outward>0?z0:z1):
        (r.outward>0?x0:x1);
      const canopy=doorway+r.outward*.44;
      buildBox(name+' entrance canopy',r.axis==='h'?x:canopy,h-.20,
        r.axis==='h'?canopy:z,r.axis==='h'?breadth:.9,.12,
        r.axis==='v'?breadth:.9,finish);
      for(const sign of [-1,1]){
        const along=r.axis==='h'?x+sign*(breadth/2-.14):z+sign*(breadth/2-.14);
        const outer=doorway+r.outward*.81;
        buildBox(name+' support post',r.axis==='h'?along:outer,
          (h-.27)/2,r.axis==='v'?along:outer,.085,h-.27,.085,accent);
      }
    }
  };
  const addFacadePattern=(id,axis,center,across,span,outward,height)=>{
    const type=BUILD_FACADE_FINISHES[id]?.pattern;
    if(!type)return;
    const pos=across+outward*.14,accent=M.trim;
    const line=(y,thick)=>buildBox('F5-C.2 facade course',
      axis==='h'?center:pos,y,axis==='v'?center:pos,
      axis==='h'?span:.019,thick,axis==='v'?span:.019,accent);
    if(type==='brick'||type==='clapboard'){
      const count=type==='brick'?8:12;
      for(let k=1;k<count;k++)line(height*k/count,.024);
    }else if(type==='stone'){
      for(const fract of [.27,.54,.81])line(height*fract,.032);
    }else if(type==='timber'){
      const count=Math.min(12,Math.max(2,Math.ceil(span/1.4)));
      for(let k=0;k<=count;k++){
        const along=center-span/2+span*k/count;
        buildBox('F5-C.2 facade timber batten',
          axis==='h'?along:pos,height/2,axis==='v'?along:pos,
          axis==='h'?.054:.018,height-.14,axis==='v'?.054:.018,accent);
      }
    }
  };
  const drawConstructionFacades=state=>{
    if(constructionWallMode==='down')return;
    const coatings=state.materials?.facade||{},opened=constructionOpeningEdgeIds(state);
    const h=BUILD_WALL_HEIGHTS[state.wallHeightClass||'normal'].value;
    const grouped=new Map();
    for(const wall of constructionExteriorSegments(state)){
      if(opened.has(wall.id))continue;
      const id=coatings[wall.id];if(!BUILD_FACADE_FINISHES[id])continue;
      const coordinate=wall.starterSide
        ?(wall.starterSide==='north'?-4.34+starterShellOffset(state,'north')
          :wall.starterSide==='south'?4.34+starterShellOffset(state,'south')
          :wall.starterSide==='west'?-4.97+starterShellOffset(state,'west')
          :14.25+starterShellOffset(state,'east'))
        :(wall.axis==='h'?wall.j:wall.i)*.5;
      if(constructionWallMode==='cut'&&(wall.axis==='h'?coordinate>0:coordinate>14))continue;
      const key=wall.axis+'|'+coordinate+'|'+wall.outward+'|'+id;
      if(!grouped.has(key))grouped.set(key,{axis:wall.axis,coordinate,
        outward:wall.outward,id,points:[]});
      grouped.get(key).points.push(wall.axis==='h'?wall.i:wall.j);
    }
    for(const {axis,coordinate,outward,id,points} of grouped.values()){
      points.sort((a,b)=>a-b);
      let start=points[0],prev=start;
      const flush=()=>{
        const span=(prev-start+1)*.5,center=(start+prev+1)*.25;
        const face=coordinate+outward*.106;
        buildBox('F5-C.2 real facade '+id,axis==='h'?center:face,h/2,
          axis==='v'?center:face,axis==='h'?span:.027,h-.12,
          axis==='v'?span:.027,finishMaterial(id));
        addFacadePattern(id,axis,center,coordinate,span,outward,h-.12);
      };
      for(const next of [...points.slice(1),Infinity]){
        if(next===prev+1){prev=next;continue;}
        flush();start=next;prev=next;
      }
    }
  };
  const renderConstructionRoofs=state=>{
    if(!buildMode||!roofPreview)return;
    for(const roof of state.roofModules||[]){
      const color=ROOF_MATERIALS[roof.materialId]?.color;
      if(!color)continue;
      if(!roofPalette.has(roof.materialId)){
        const m=mat(color);m.cull=pc.CULLFACE_NONE;m.update();
        roofPalette.set(roof.materialId,m);
      }
      const wallHeight=BUILD_WALL_HEIGHTS[state.wallHeightClass||'normal'].value;
      const shape=roofMeshGeometry(roof,{wallHeight});
      const mesh=new pc.Mesh(app.graphicsDevice);
      mesh.setPositions(shape.positions);
      mesh.setIndices(shape.indices);
      mesh.setNormals(pc.calculateNormals(shape.positions,shape.indices));
      mesh.update();
      const entity=new pc.Entity('F5-C.1 '+roof.styleId+' '+roof.id);
      entity.addComponent('render',{
        meshInstances:[new pc.MeshInstance(mesh,roofPalette.get(roof.materialId))]
      });
      app.root.addChild(entity);constructionNodes.push(entity);roofMeshes.push(mesh);
      // Fascia follows every section edge, reinforcing the roof silhouette.
      const x0=roof.i0*.5-roof.eaves,x1=roof.i1*.5+roof.eaves;
      const z0=roof.j0*.5-roof.eaves,z1=roof.j1*.5+roof.eaves;
      const cx=(x0+x1)/2,cz=(z0+z1)/2;
      for(const z of [z0,z1])
        buildBox('F5-C roof fascia X',cx,wallHeight+.125,z,x1-x0,.09,.085,M.trim);
      for(const x of [x0,x1])
        buildBox('F5-C roof fascia Z',x,wallHeight+.125,cz,.085,.09,z1-z0,M.trim);
    }
  };
  const drawConstructionFinishes=state=>{
    const finish=state.materials||{};
    const height=BUILD_WALL_HEIGHTS[state.wallHeightClass||'normal'].value;
    // Group floor paint by material + row; a recolored room costs one slab
    // per material run rather than a fresh PlayCanvas entity for every tile.
    const rows=new Map();
    for(const [key,id] of Object.entries(finish.floor||{})){
      if(!BUILD_FINISHES.floor[id])continue;
      const [i,j]=key.split(',').map(Number);
      if(!Number.isSafeInteger(i)||!Number.isSafeInteger(j))continue;
      const group=j+'|'+id;
      if(!rows.has(group))rows.set(group,{j,id,values:[]});
      rows.get(group).values.push(i);
    }
    for(const {j,id,values} of rows.values()){
      values.sort((a,b)=>a-b);
      let lo=values[0],last=lo;
      const draw=()=>buildBox('F5-B finished floor '+id,(lo+last+1)*.25,.053,
        (j+.5)*.5,(last-lo+1)*.5,.026,.5,finishMaterial(id));
      for(const i of [...values.slice(1),Infinity]){
        if(i===last+1){last=i;continue;}draw();lo=i;last=i;
      }
    }
    // Group pattern strokes into long runs: no one-mesh-per-tile storm.
    const patternRows=new Map(),patternCols=new Map();
    const register=(map,fixed,index,pattern)=>{
      const key=fixed+'|'+pattern;
      if(!map.has(key))map.set(key,{fixed,pattern,values:[]});
      map.get(key).values.push(index);
    };
    for(const [key,id] of Object.entries(finish.floor||{})){
      const pattern=BUILD_FINISHES.floor[id]?.pattern;
      if(!pattern)continue;
      const [i,j]=key.split(',').map(Number);
      if(pattern==='planks-x'||pattern==='mosaic')register(patternRows,j,i,pattern);
      if(pattern==='planks-z'||pattern==='mosaic')register(patternCols,i,j,pattern);
    }
    const patternRuns=(groups,axis)=>{
      for(const {fixed,pattern,values} of groups.values()){
        values.sort((a,b)=>a-b);
        let lo=values[0],last=lo;
        const flush=()=>{
          const span=(last-lo+1)*.5,mid=(lo+last+1)*.25;
          const at=(fixed+(pattern==='mosaic'?1:.5))*.5;
          buildBox('F5-B.4 '+pattern+' '+axis,
            axis==='x'?mid:at,.082,axis==='z'?mid:at,
            axis==='x'?span:.016,.012,axis==='z'?span:.016,patternTrim);
        };
        for(const next of [...values.slice(1),Infinity]){
          if(next===last+1){last=next;continue;}
          flush();lo=next;last=next;
        }
      }
    };
    patternRuns(patternRows,'x');patternRuns(patternCols,'z');
    // Ceiling is visible only on explicit request in Build; never in Life.
    if(buildMode&&ceilingPreview){
      const ceilings=new Map();
      for(const [key,id] of Object.entries(finish.ceiling||{})){
        if(!BUILD_FINISHES.ceiling[id])continue;
        const [i,j]=key.split(',').map(Number),group=j+'|'+id;
        if(!ceilings.has(group))ceilings.set(group,{j,id,values:[]});
        ceilings.get(group).values.push(i);
      }
      for(const {j,id,values} of ceilings.values()){
        values.sort((a,b)=>a-b);
        let lo=values[0],last=lo;
        const flush=()=>buildBox('F5-B.4 ceiling '+id,(lo+last+1)*.25,
          height-.065,(j+.5)*.5,(last-lo+1)*.5,.065,.5,finishMaterial(id));
        for(const next of [...values.slice(1),Infinity]){
          if(next===last+1){last=next;continue;}
          flush();lo=next;last=next;
        }
      }
    }
    if(constructionWallMode==='down')return;
    const faces=new Map(),opened=constructionOpeningEdgeIds(state);
    for(const edge of state.wallEdges){
      if(opened.has(edge.id))continue;
      if(constructionWallMode==='cut'&&
        (edge.axis==='h'?edge.j*.5>0:edge.i*.5>14))continue;
      for(const face of ['a','b']){
        const id=finish.wall?.[edge.id]?.[face];
        if(!BUILD_FINISHES.wall[id])continue;
        const group=edge.axis+'|'+(edge.axis==='h'?edge.j:edge.i)+'|'+face+'|'+id;
        if(!faces.has(group))faces.set(group,{axis:edge.axis,position:edge.axis==='h'?edge.j:edge.i,face,id,values:[]});
        faces.get(group).values.push(edge.axis==='h'?edge.i:edge.j);
      }
    }
    for(const {axis,position,face,id,values} of faces.values()){
      values.sort((a,b)=>a-b);
      let lo=values[0],last=lo;
      const draw=()=>{
        const span=(last-lo+1)*.5,mid=(lo+last+1)*.25,side=face==='a'?-1:1;
        buildBox('F5-B wall finish '+id,
          axis==='h'?mid:position*.5+side*.081,height/2,
          axis==='v'?mid:position*.5+side*.081,
          axis==='h'?span:.02,height-.18,axis==='v'?span:.02,finishMaterial(id));
         addWallPattern(id,axis,mid,position*.5,span,face,.109);
      };
      for(const i of [...values.slice(1),Infinity]){
        if(i===last+1){last=i;continue;}draw();lo=i;last=i;
      }
    }
    // Paint on the original house uses the SAME physical wall sections.
    // A window, doorway or demolished part must be a real hole in the paint.
    const starterSegments=starterShellSegments(state);
    const removed=new Set(state.starterRemoved||[]);
    const renderLine={
      north:-4.34+starterShellOffset(state,'north'),
      south:4.34+starterShellOffset(state,'south'),
      west:-4.97+starterShellOffset(state,'west'),
      east:14.25+starterShellOffset(state,'east')
    };
    for(const side of ['north','west','east','south']){
      if((side==='east'||side==='south')&&constructionWallMode!=='up')continue;
      const segments=starterSegments.filter(w=>w.starterSide===side&&
        !opened.has(w.id)&&!removed.has(w.id));
      if(!segments.length)continue;
      const axis=segments[0].axis,point=w=>axis==='h'?w.i:w.j;
      const sorted=segments.sort((a,b)=>point(a)-point(b));
      for(const face of ['a','b']){
        const id=finish.wall?.['starter:'+side]?.[face];
        if(!BUILD_FINISHES.wall[id])continue;
        let first=sorted[0],last=first;
        const flush=()=>{
          const span=(point(last)-point(first)+1)*.5;
          const center=(point(last)+point(first)+1)*.25;
          const offset=(face==='a'?-1:1)*.096;
          buildBox('F5-B original wall finish '+id,
            axis==='h'?center:renderLine[side]+offset,height/2,
            axis==='v'?center:renderLine[side]+offset,
            axis==='h'?span:.023,height-.22,axis==='v'?span:.023,finishMaterial(id));
           addWallPattern(id,axis,center,renderLine[side],span,face,.124);
        };
        for(const next of sorted.slice(1)){
          if(point(next)===point(last)+1){last=next;continue;}
          flush();first=next;last=next;
        }flush();
      }
    }
    drawConstructionFacades(state);
  };
  const syncConstructionRender=(force=false)=>{
    const state=game.world.construction;
    if(!force&&renderedConstruction===state&&renderedWallMode===constructionWallMode&&
      renderedRoofPreview===roofPreview)return;
    renderedConstruction=state;renderedWallMode=constructionWallMode;
    renderedRoofPreview=roofPreview;
    clearConstructionNodes();
    lotGround.enabled=!(game.world?.outdoors?.pools||[]).some(p=>p.cells?.length);
    const raised=constructionWallMode!=='down';
    const height=BUILD_WALL_HEIGHTS[state.wallHeightClass||'normal'].value;
    const w=starterShellOffset(state,'west'),e=starterShellOffset(state,'east');
    const n=starterShellOffset(state,'north'),s=starterShellOffset(state,'south');
    const width=19.27+e-w,depth=8.65+s-n;
    const widthCenter=4.625+(w+e)/2,depthCenter=(n+s)/2;
    // The old visible planks end at +/-4.325 while the construction grid
    // begins at +/-4.5. Bridge that seam only on sides actually extended,
    // leaving the accepted original floor appearance unchanged before edits.
    const floorMinZ=n<0?-4.515:-4.325,floorMaxZ=s>0?4.515:4.325;
    starterFloorSurface.setPosition(4.625,-.032,(floorMinZ+floorMaxZ)/2);
    starterFloorSurface.setLocalScale(19.25,.12,floorMaxZ-floorMinZ);
    // Preserve exact legacy geometry at zero offset. Resizing moves the real
    // original walls, their coping and skirting, not merely an outline.
    legacyWallNodes[0].setPosition(widthCenter,height/2-.05,-4.34+n);
    legacyWallNodes[0].setLocalScale(width,height,.16);
    legacyWallNodes[1].setPosition(-4.97+w,height/2-.05,depthCenter);
    legacyWallNodes[1].setLocalScale(.16,height,depth);
    legacyWallNodes[2].setPosition(widthCenter,height+.01,-4.30+n);
    legacyWallNodes[2].setLocalScale(19.35+e-w,.13,.2);
    legacyWallNodes[3].setPosition(-4.96+w,height+.01,depthCenter);
    legacyWallNodes[3].setLocalScale(.20,.13,8.68+s-n);
    legacySkirts[0].setPosition(widthCenter,.16,-4.19+n);
    legacySkirts[0].setLocalScale(19.25+e-w,.18,.13);
    legacySkirts[1].setPosition(-4.83+w,.16,depthCenter);
    legacySkirts[1].setLocalScale(.13,.18,8.5+s-n);
    starterBackDecor.setPosition(0,0,n);
    starterLeftDecor.setPosition(w,0,0);
    const removedStarter=new Set(state.starterRemoved||[]);
    const openingStarter=constructionOpeningEdgeIds(state);
    const originalSegments=starterShellSegments(state);
    const changedStarter=new Set(originalSegments.filter(edge=>
      removedStarter.has(edge.id)||openingStarter.has(edge.id)).map(edge=>edge.starterSide));
    const solidStarter=new Set(state.starterSolidSides||[]);
    // Original walls are still 100% their authored procedural material until
    // first edit. Afterwards, rebuild only that side from physical half-meter
    // sections: it is impossible for a long opaque box to cover a doorway.
    legacyWallNodes[0].enabled=raised&&!changedStarter.has('north');
    legacyWallNodes[2].enabled=raised&&!changedStarter.has('north');
    legacyWallNodes[1].enabled=raised&&!changedStarter.has('west');
    legacyWallNodes[3].enabled=raised&&!changedStarter.has('west');
    legacySkirts[0].enabled=!changedStarter.has('north');
    legacySkirts[1].enabled=!changedStarter.has('west');
    for(const node of starterBackWindowNodes)node.enabled=!starterBackWindowCovered(state);
    const originalLines={north:-4.34+n,west:-4.97+w,south:4.34+s,east:14.25+e};
    const drawStarterSide=side=>{
      const sections=originalSegments.filter(e=>e.starterSide===side&&
        !removedStarter.has(e.id)&&!openingStarter.has(e.id));
      if(!sections.length)return;
      const axis=sections[0].axis,point=e=>axis==='h'?e.i:e.j;
      sections.sort((a,b)=>point(a)-point(b));
      let first=sections[0],last=first;
      const flush=()=>{
        const length=(point(last)-point(first)+1)*.5;
        const center=(point(last)+point(first)+1)*.25;
        const x=axis==='h'?center:originalLines[side];
        const z=axis==='v'?center:originalLines[side];
        const front=side==='south'||side==='east';
        if(constructionWallMode==='down'||(front&&constructionWallMode==='cut')){
          buildBox('F5-B.3 original wall cut outline',x,.135,z,
            axis==='h'?length:.14,.18,axis==='v'?length:.14,M.trim);
        }else{
          buildBox('F5-B.3 original structural wall',x,height/2-.05,z,
            axis==='h'?length:.16,height,axis==='v'?length:.16,
            side==='west'?M.wall2:M.wall);
          buildBox('F5-B.3 original coping',x,height+.01,z,
            axis==='h'?length:.2,.13,axis==='v'?length:.2,M.trim);
        }
        // Painted trim follows the same physical spans, never a deleted hole.
        if(!(front&&constructionWallMode==='cut'))
          buildBox('F5-B.3 original baseboard',x,.16,z,
            axis==='h'?length:.14,.18,axis==='v'?length:.14,M.trim);
      };
      for(const next of sections.slice(1)){
        if(point(next)===point(last)+1){last=next;continue;}
        flush();first=next;last=next;
      }flush();
    };
    for(const side of ['north','west','east','south'])
      if(changedStarter.has(side)||solidStarter.has(side))drawStarterSide(side);
    // The old apartment has an open front/right cutaway. Render their
    // editable boundary lines in Build; never create a surprise A* barrier.
    if(buildMode){
      if(!solidStarter.has('south')&&!changedStarter.has('south'))
        buildBox('F5 starter front edge',widthCenter,.092,4.5+s,
          19+e-w,.12,.11,M.trim);
      if(!solidStarter.has('east')&&!changedStarter.has('east'))
        buildBox('F5 starter right edge',14+e,.092,depthCenter,
          .11,.12,9+s-n,M.trim);
    }
    if(state.legacy){
      if(constructionWallMode==='up'){
        buildBox('F5 starter front up',widthCenter,height/2-.05,4.34+s,width,height,.16,M.wall);
        buildBox('F5 starter right up',14.25+e,height/2-.05,depthCenter,.16,height,depth,M.wall);
      }
      drawConstructionFinishes(state);
      renderConstructionPorches(state);
      renderConstructionRoofs(state);
      return;
    }
    const grid=.5,base=new Set();
    for(let i=-10;i<28;i++)for(let j=-9;j<9;j++)base.add(i+','+j);
    const addedByRow=new Map();
    for(const key of state.floorCells){
      if(base.has(key))continue;
      const [i,j]=key.split(',').map(Number);
      if(!addedByRow.has(j))addedByRow.set(j,[]);
      addedByRow.get(j).push(i);
    }
    for(const [j,values] of addedByRow){
      values.sort((a,b)=>a-b);
      let start=values[0],previous=values[0];
      for(const i of [...values.slice(1),Infinity]){
        if(i===previous+1){previous=i;continue;}
        const span=previous-start+1,x=(start+(previous+1))*.25,z=(j+.5)*.5;
        buildBox('F5 floor foundation',x,-.28,z,span*.5,.45,.5,M.edge);
        buildBox('F5 floor surface',x,-.031,z,span*.5,.12,.5,M.floor);
        start=i;previous=i;
      }
    }
    const opened=constructionOpeningEdgeIds(state),
      originalById=new Map(originalSegments.map(w=>[w.id,w]));
    // Solid wall runs are coalesced into a handful of draw calls per uninterrupted stretch.
    const byLine=new Map();
    for(const w of state.wallEdges){
      if(opened.has(w.id))continue;
      const line=w.axis+':'+(w.axis==='h'?w.j:w.i);
      if(!byLine.has(line))byLine.set(line,[]);
      byLine.get(line).push(w);
    }
    const wallHeight=raised?height-.03:.19,wallY=raised?height/2-.02:.13;
    const exterior=constructionWallMode==='up';
    for(const walls of byLine.values()){
      const axis=walls[0].axis;walls.sort((a,b)=>axis==='h'?a.i-b.i:a.j-b.j);
      let start=walls[0],prev=walls[0];
      const draw=()=>{
        const len=(axis==='h'?prev.i-start.i:prev.j-start.j)+1;
        const x=axis==='h'?(start.i+prev.i+1)*.25:start.i*.5;
        const z=axis==='v'?(start.j+prev.j+1)*.25:start.j*.5;
        const faceCamera=axis==='h'?z>0:x>14;
        if(constructionWallMode==='cut'&&faceCamera){
          buildBox('F5 cutaway outline',x,.13,z,axis==='h'?len*.5:.14,.19,axis==='v'?len*.5:.14,M.trim);
        }else{
          buildBox('F5 structural wall',x,wallY,z,axis==='h'?len*.5:.14,
            wallHeight,axis==='v'?len*.5:.14,M.wall2);
          if(raised)buildBox('F5 wall coping',x,height+.02,z,axis==='h'?len*.5:.16,.12,axis==='v'?len*.5:.16,M.trim);
        }
      };
      for(const w of walls.slice(1)){
        const sequential=axis==='h'?w.i===prev.i+1:w.j===prev.j+1;
        if(!sequential){draw();start=w;}prev=w;
      }draw();
    }
    // Openings are true holes in wall segments, not decals. The single
    // variant ID chooses the procedural frame, panel and window proportions.
    // A 2m opening is physically four .5m segments in both render and A*.
    for(const opening of state.openings){
      const edges=opening.edgeIds.map(id=>state.wallEdges.find(w=>w.id===id)||
        originalById.get(id)).filter(Boolean);
      if(!edges.length)continue;
      const variantId=constructionOpeningStyle(opening);
      const design=BUILD_OPENING_STYLES[variantId];
      if(!design)continue;
      const axis=edges[0].axis,wide=design.sections===4;
      const side=edges[0].starterSide;
      const x=side==='west'||side==='east'?originalLines[side]:
        axis==='h'?edges.reduce((n,w)=>n+w.i,0)/edges.length*.5+.25:edges[0].i*.5;
      const z=side==='north'||side==='south'?originalLines[side]:
        axis==='v'?edges.reduce((n,w)=>n+w.j,0)/edges.length*.5+.25:edges[0].j*.5;
      const width=edges.length*.5,window=design.type==='window';
      const spanX=val=>axis==='h'?val:.15;
      const spanZ=val=>axis==='v'?val:.15;
      const cross=(name,y,height,material,widthOverride=width)=>
        buildBox(name,x,y,z,spanX(widthOverride),height,spanZ(widthOverride),material);
      const upright=(name,distance,y,height,material)=>
        buildBox(name,x+(axis==='h'?distance:0),y,
          z+(axis==='v'?distance:0),axis==='h'?.10:.16,height,
          axis==='v'?.10:.16,material);
      if(constructionWallMode==='down'||(constructionWallMode==='cut'&&
        (axis==='h'?z>0:x>14))){
        cross('F5-B opening threshold',.115,.16,M.trim);continue;
      }
      if(window){
        const dimensions={
          'window.classic':{bottom:.95,top:2.38,glassWidth:width-.18},
          'window.panorama':{bottom:.49,top:2.55,glassWidth:width-.18},
          'window.high':{bottom:1.52,top:2.64,glassWidth:width-.18},
          'window.slim':{bottom:.96,top:2.40,glassWidth:.56}
        }[variantId];
        if(!dimensions)continue;
        const {bottom,glassWidth}=dimensions;
        const top=Math.min(dimensions.top,height-.2),glassHeight=top-bottom;
        cross('F5-B window lower solid wall',bottom/2,bottom,M.wall);
        cross('F5-B window upper solid wall',(height+top)/2,height-top,M.wall);
        if(glassWidth<width-.25){
          for(const side of [-1,1])upright('F5-B narrow window reveal',
            side*(glassWidth+(width-glassWidth)/2)/2,(bottom+top)/2,
            glassHeight,M.wall2);
        }
        cross('F5-B window sill',bottom,.09,M.paleWood,glassWidth+.12);
        cross('F5-B window header',top,.09,M.paleWood,glassWidth+.12);
        for(const side of [-1,1])upright('F5-B glazed window jamb',
          side*glassWidth/2,(bottom+top)/2,glassHeight+.12,M.paleWood);
        buildBox('F5-B glazed pane '+variantId,x,(bottom+top)/2,z,
          spanX(glassWidth-.08),glassHeight-.11,spanZ(glassWidth-.08),M.glass);
        if(variantId!=='window.slim'){
          upright('F5-B window vertical glazing bar',0,(bottom+top)/2,glassHeight,M.cream);
          if(variantId==='window.classic')
            cross('F5-B window horizontal glazing bar',(bottom+top)/2,.06,M.cream,glassWidth);
        }
        continue;
      }
      const isArch=design.type==='arch',frame=isArch?M.trim:
        variantId==='door.glass'?M.slate:M.paleWood;
      for(const side of [-1,1])upright('F5-B portal jamb '+variantId,
        side*width/2,height/2,height,frame);
      cross('F5-B portal lintel',(height+2.30)/2,height-2.30,M.wall);
      if(isArch){
        const steps=wide?5:4;
        // Concentric stepped head of original procedural masonry; the opening
        // remains body-clear at all points below 1.94m.
        for(let i=0;i<steps;i++){
          const inset=i*.072,y=Math.min(2.51,height-.16)-i*.10;
          for(const sign of [-1,1])
            upright('F5-B arch curve '+variantId,
              sign*(width/2-.11-inset),y,.20,M.trim);
        }
        continue;
      }
      const createLeaf=(name,hingeDistance,leafWidth,direction)=>{
        const pivot=new pc.Entity('F5-B real swinging '+name);
        app.root.addChild(pivot);constructionNodes.push(pivot);
        pivot.setPosition(x+(axis==='h'?hingeDistance:0),0,
          z+(axis==='v'?hingeDistance:0));
        const center=direction*leafWidth/2;
        primitive('box',name+' hinged panel',
          axis==='h'?center:0,1.12,axis==='v'?center:0,
          axis==='h'?leafWidth-.07:.075,2.20,axis==='v'?leafWidth-.07:.075,
          variantId==='door.glass'?M.glass:M.wood,pivot);
        if(variantId==='door.glass'){
          primitive('box',name+' vertical frame',
            axis==='h'?center:0,1.12,axis==='v'?center:0,
            axis==='h'?.065:.095,2.18,axis==='v'?.065:.095,M.slate,pivot);
        }else{
          primitive('box',name+' inset panel',
            axis==='h'?center:0,1.14,axis==='v'?center:0,
            axis==='h'?leafWidth-.20:.083,1.68,axis==='v'?leafWidth-.20:.083,
            M.paleWood,pivot);
        }
        automaticDoors.push({pivot,x,z,rotation:0,sign:direction*(axis==='h'?1:-1)});
      };
      if(variantId==='door.double'){
        createLeaf('double left',-width/2,width/2,1);
        createLeaf('double right',width/2,width/2,-1);
      }else createLeaf(variantId,-width/2,width,1);
    }
    drawConstructionFinishes(state);
    renderConstructionPorches(state);
    renderConstructionRoofs(state);
    // UP mode adds former open-front boundaries for an exterior view only.
    // These are cosmetic: no surprise path block in legacy saves.
    if(exterior){
      if(!solidStarter.has('south')&&!changedStarter.has('south'))
        buildBox('F5 legacy front up',widthCenter,height/2-.05,4.34+s,width,height,.16,M.wall);
      if(!solidStarter.has('east')&&!changedStarter.has('east'))
        buildBox('F5 legacy right up',14.25+e,height/2-.05,depthCenter,.16,height,depth,M.wall);
    }
  };
  syncConstructionRender(true);
  // Wall art: one picture, one shelf and one window with sky-coloured panes.
  starterBackWindowNodes.push(
    box('window frame',-2.18,1.87,-4.16,2.0,1.28,.1,M.paleWood,starterBackDecor),
    box('window',-2.18,1.87,-4.06,1.77,1.08,.08,M.blue,starterBackDecor),
    box('window cross vertical',-2.18,1.87,-3.99,.09,1.14,.13,M.cream,starterBackDecor),
    box('window cross horizontal',-2.18,1.88,-3.99,1.84,.09,.13,M.cream,starterBackDecor)
  );
  for(const node of starterBackWindowNodes)
    node.enabled=!starterBackWindowCovered(game.world.construction);
  box('landscape',.2,2.12,-4.13,1.1,.72,.12,M.wood,starterBackDecor);
  box('landscape inside',.2,2.12,-4.03,.93,.56,.07,M.slate,starterBackDecor);
  ball('art sun',.42,2.22,-3.97,.25,.25,.04,M.yellow,starterBackDecor);
  box('shelf on left wall',-4.72,1.74,.15,.27,.1,1.2,M.paleWood,starterLeftDecor);
  for (let i=0;i<3;i++) box('books',-4.69,1.91,-.25+i*.22,.21,.32,.13,[M.pink,M.cream,M.green][i],starterLeftDecor);

  // A physical bed is a single transform, including two separately reserved quilts.
  const quilts={},casQuiltHidden=new WeakSet();
  withDecor('bed',()=>{
    touchBox('bed','bed frame',BED_LAYOUT.centerX,BED_LAYOUT.frameY,BED_LAYOUT.centerZ,
    2.42,BED_LAYOUT.frameHeight,2.52,M.wood);
  touchBox('bed','mattress',BED_LAYOUT.centerX,BED_LAYOUT.mattressY,BED_LAYOUT.centerZ,
    BED_LAYOUT.width,BED_LAYOUT.mattressHeight,BED_LAYOUT.depth,M.white);
  // Two separate quilts cover the two independent sleepers.
  for(const [slot,color] of [['left',M.mint],['right',M.peach]]){
    const bx=BED_SLOTS[slot].x;
    quilts[slot]={
      body:box('duvet '+slot,bx,.53,-.49,1.02,.15,.45,color),
      trim:box('duvet trim '+slot,bx,.62,-.69,.98,.025,.045,M.cream)
    };
  }
  touchBox('bed','bed headboard',-2.62,.82,-2.69,2.47,.95,.17,M.paleWood);
  touchBox('bed','pillow left',-3.15,.54,-2.18,.87,.19,.50,M.cream);
  touchBox('bed','pillow right',-2.10,.54,-2.18,.87,.19,.50,M.peach);
  });
  withDecor('nightstand',()=>{
    box('side table',-4.23,.38,-3.35,.65,.64,.68,M.paleWood);
    cylinder('lamp base',-4.23,.76,-3.35,.22,.10,.22,M.white);
    cylinder('lamp stem',-4.23,.94,-3.35,.055,.32,.055,M.slate);
    cylinder('lamp shade',-4.23,1.17,-3.35,.45,.32,.45,M.yellow);
  });

  // The door pivot and shelf are children of the same moved fridge instance.
  let fridgeFood,fridgeHinge;
  withDecor('fridge',()=>{
  touchBox('fridge','fridge',3.43,.99,-2.85,1.12,1.98,1.14,M.cream);
  box('fridge shadow seam',3.43,1.49,-2.26,1.06,.035,.03,M.trim);
  box('fridge lower handle',3.01,.64,-2.20,.055,.27,.075,M.slate);
  // Shelf is in front of the fridge body but behind the closed door.
  box('fridge interior',3.43,1.46,-2.247,1.03,.85,.045,M.blue);
  box('fridge interior shelf',3.43,1.25,-2.18,1.02,.045,.11,M.cream);
  fridgeFood=ball('fridge portion on shelf',3.24,1.38,-2.22,.20,.18,.20,M.yellow);
  markFurnitureOverlay(fridgeFood);fridgeFood.enabled=false;
  // A real right-side hinge opens away from the resident at left approach.
  fridgeHinge = new pc.Entity('Fridge door hinge');
  decorDrawing.node.addChild(fridgeHinge);
  fridgeHinge.setLocalPosition(FRIDGE_LAYOUT.hinge.x-decorDrawing.origin.x,
    FRIDGE_LAYOUT.hinge.y,FRIDGE_LAYOUT.hinge.z-decorDrawing.origin.z);
  box('fridge upper door',-.55,0,.055,FRIDGE_LAYOUT.doorWidth,.91,.08,M.cream,fridgeHinge);
  box('door handle',-.94,.07,.13,.05,.31,.055,M.slate,fridgeHinge);
  });
  // V3: original kitchen counter is a saved starter fixture, not an extra free product.
  // Parent its old procedural parts to the canonical home-counter-1 so both
  // old/new households receive the Meshy visual, while cupboards remain on the wall.
  withDecor('counter',()=>{
    box('kitchen cabinet',1.68,.46,-3.31,2.20,.91,.89,M.paleWood);
    box('countertop',1.68,.95,-3.31,2.3,.11,1.01,M.cream);
    box('sink',1.04,1.017,-3.31,.66,.012,.43,M.slate);
    cylinder('faucet',1.0,1.20,-3.54,.06,.33,.06,M.slate);
  });
  box('kitchen top cabinets',1.48,2.12,-4.02,2.1,.85,.55,M.mint);
  for(let i=0;i<2;i++) box('cabinet handle',.87+i*.9,2.12,-3.726,.20,.035,.04,M.paleWood);
  box('ceramic cup',2.29,1.08,-3.28,.24,.21,.24,M.pink);
  box('kitchen rug',1.57,.036,-2.39,1.8,.01,.70,M.rug);

  // Lounge with sofa, rug, coffee table and TV.
  box('living rug',1.24,.034,1.19,4.15,.015,3.1,M.cream);
  box('rug center',1.24,.045,1.19,3.84,.012,2.78,M.rug);
  // Complete seat and contact shell share the saved physical sofa instance.
  withDecor('sofa',()=>{
  touchBox('sofa','sofa seat',SOFA_LAYOUT.x,SOFA_LAYOUT.seatCenterY,SOFA_LAYOUT.z,
    SOFA_LAYOUT.seatWidth,SOFA_LAYOUT.seatHeight,SOFA_LAYOUT.seatDepth,M.peach);
  touchBox('sofa','sofa back',SOFA_LAYOUT.x,SOFA_LAYOUT.backCenterY,SOFA_LAYOUT.backZ,
    2.52,SOFA_LAYOUT.backHeight,.29,M.rust);
  touchBox('sofa','sofa arm left',.11,SOFA_LAYOUT.armCenterY,SOFA_LAYOUT.z,
    .30,SOFA_LAYOUT.armHeight,1.21,M.rust);
  touchBox('sofa','sofa arm right',2.58,SOFA_LAYOUT.armCenterY,SOFA_LAYOUT.z,
    .30,SOFA_LAYOUT.armHeight,1.21,M.rust);
  touchBox('sofa','sofa pillow left',.72,SOFA_LAYOUT.pillowCenterY,SOFA_LAYOUT.pillowZ,
    .63,SOFA_LAYOUT.pillowHeight,.23,M.cream);
  touchBox('sofa','sofa pillow right',1.99,SOFA_LAYOUT.pillowCenterY,SOFA_LAYOUT.pillowZ,
    .63,SOFA_LAYOUT.pillowHeight,.23,M.mint);
  });
  // Leave a navigable front approach so residents do not cross the sofa arm.
  withDecor('table',()=>{
    // The blocker for ray-picking now follows the instance footprint below.
    box('coffee table top',1.34,.40,-.26,1.47,.12,.73,M.paleWood);
    for(let x of [.74,1.94]) for(let z of [-.53,.01])
      cylinder('table leg',x,.20,z,.085,.33,.085,M.wood);
    // R5b original tiny tabletop arrangement, parented to the real table.
    // Template clones follow purchased furniture, rotations, storage and sales.
    const dateSet=new pc.Entity('R5b romantic tableware');
    decorDrawing.node.addChild(markFurnitureOverlay(dateSet));
    dateSet.enabled=false;
    const candleGlow=mat('#ffd39c',{emissive:.65});
    const bouquet=mat('#d17f93');
    cylinder('R5b candle plate',0,.482,0,.25,.025,.25,M.yellow,dateSet);
    cylinder('R5b candle wax',0,.563,0,.10,.14,.10,M.cream,dateSet);
    ball('R5b candle flame',0,.68,0,.078,.12,.078,candleGlow,dateSet);
    cylinder('R5b cup left',-.35,.526,.09,.16,.13,.16,M.peach,dateSet);
    cylinder('R5b cup right',.35,.526,.09,.16,.13,.16,M.mint,dateSet);
    cylinder('R5b flower vase',0,.522,-.19,.13,.12,.13,M.white,dateSet);
    cylinder('R5b flower stem',0,.635,-.19,.026,.16,.026,M.darkGreen,dateSet);
    ball('R5b flower petal 1',-.065,.721,-.19,.14,.095,.11,bouquet,dateSet);
    ball('R5b flower petal 2',.062,.706,-.20,.13,.085,.11,M.pink,dateSet);
  });
  // One shadowless warm light plus five tiny accents, all opt-in during the
  // ACTUAL consented shared evening; no extra saved or collided entities.
  const dateLight=new pc.Entity('R5b warm date light');
  dateLight.addComponent('light',{type:'omni',color:new pc.Color(.98,.79,.62),
    intensity:.28,range:2.6,castShadows:false});
  app.root.addChild(dateLight);dateLight.enabled=false;
  const dateSparkMaterials=[mat('#ffd0a1',{emissive:.7}),
    mat('#eeb3b4',{emissive:.55})];
  const dateAccents=Array.from({length:5},(_,i)=>{
    const glow=ball('R5b evening sparkle '+i,0,0,0,.08,.08,.08,dateSparkMaterials[i%2]);
    glow.enabled=false;return glow;
  });
  withDecor('tv',()=>{
    touchBox('tv','tv console',3.91,.41,.37,.66,.73,1.69,M.paleWood);
    box('tv screen',3.52,1.35,.36,.16,1.07,1.62,M.dark);
    touchBox('tv','tv glass',3.42,1.35,.36,.045,.89,1.44,M.slate);
    // Cheap original broadcast colours, no copyrighted footage or heavy video.
    const program=box('tv program',3.386,1.35,.36,.025,.77,1.26,M.mint);
    markFurnitureOverlay(program,'tv-screen');program.enabled=false;
    box('tv stand',3.67,.80,.37,.35,.12,.28,M.black);
  });

  // Share one opaque mosaic material between shower and toilet privacy shells.
  const mosaicMaterial=createPrivacyMosaicMaterial(pc,app.graphicsDevice);
  // All shower pieces and the opaque privacy group follow ONE instance.
  let showerPrivacy;
  withDecor('shower',()=>{
  touchBox('shower','shower platform',-3.67,.12,2.50,1.85,.22,1.88,M.white);
  touchBox('shower','shower back',-4.72,1.48,2.55,.13,2.68,1.92,M.blue);
  touchBox('shower','shower bar',-2.72,1.31,3.38,.08,2.5,.08,M.slate);
  touchBox('shower','shower rim',-3.66,2.53,3.40,1.86,.08,.09,M.slate);
  touchBox('shower','shower curtain',-3.67,1.60,3.40,1.70,1.61,.055,M.glass);
  cylinder('shower head',-4.41,2.27,2.19,.46,.09,.46,M.slate);
  cylinder('shower pipe',-4.41,1.85,2.19,.065,.80,.065,M.slate);
  box('shower towel',-2.55,.89,3.69,.45,.7,.08,M.mint);
  // 0.6e.1: a lightweight original floating pixel mosaic, NOT a solid box.
  // One opaque texture is shared by 3 curved shell primitives (3 draw calls).
  // The full character rig is still hidden while privacy is active; this is
  // visual decoration, never a translucent renderer or a simulated censor.
  showerPrivacy=new pc.Entity('Floating mosaic shower privacy');
  decorDrawing.node.addChild(markFurnitureOverlay(showerPrivacy));
  showerPrivacy.setLocalPosition(SHOWER_LAYOUT.interior.x-decorDrawing.origin.x,
    0,SHOWER_LAYOUT.interior.z-decorDrawing.origin.z);
  const veilWidth=SHOWER_LAYOUT.privacyWidth*.89;
  const veilDepth=SHOWER_LAYOUT.privacyDepth*.89;
  cylinder('shower mosaic cloud',0,1.25,0,veilWidth,1.95,veilDepth,
    mosaicMaterial,showerPrivacy);
  ball('shower mosaic top',0,2.23,0,veilWidth,.32,veilDepth,
    mosaicMaterial,showerPrivacy);
  ball('shower mosaic base',0,.27,0,veilWidth,.30,veilDepth,
    mosaicMaterial,showerPrivacy);
  showerPrivacy.enabled=false;
  });

  // M4: real ceramic toilet, own reachable front and opaque privacy.
  // Each physical component registers its rotated 3D picking AABB.
  let toiletPrivacy;
  withDecor('toilet',()=>{
  touchBox('toilet','toilet porcelain pedestal',TOILET_LAYOUT.interior.x,.28,
    TOILET_LAYOUT.interior.z,.70,.51,.76,M.white);
  touchBox('toilet','toilet seat',TOILET_LAYOUT.interior.x,.52,
    TOILET_LAYOUT.interior.z-.06,.76,.08,.69,M.cream);
  touchBox('toilet','toilet cistern',TOILET_LAYOUT.interior.x,.86,
    TOILET_LAYOUT.interior.z+.36,.78,.90,.28,M.white);
  touchBox('toilet','toilet flush',TOILET_LAYOUT.interior.x,1.33,
    TOILET_LAYOUT.interior.z+.36,.16,.045,.14,M.slate);
  cylinder('toilet ceramic opening',TOILET_LAYOUT.interior.x,.54,
    TOILET_LAYOUT.interior.z-.06,.50,.02,.47,M.blue);
  toiletPrivacy=new pc.Entity('Original opaque toilet privacy mosaic');
  decorDrawing.node.addChild(markFurnitureOverlay(toiletPrivacy));
  toiletPrivacy.setLocalPosition(TOILET_LAYOUT.interior.x-decorDrawing.origin.x,
    0,TOILET_LAYOUT.interior.z-decorDrawing.origin.z);
  cylinder('toilet privacy shell',0,1.18,0,
    TOILET_LAYOUT.privacyWidth,1.98,TOILET_LAYOUT.privacyDepth,
    mosaicMaterial,toiletPrivacy);
  ball('toilet privacy top',0,2.22,0,
    TOILET_LAYOUT.privacyWidth,.34,TOILET_LAYOUT.privacyDepth,
    mosaicMaterial,toiletPrivacy);
  ball('toilet privacy base',0,.22,0,
    TOILET_LAYOUT.privacyWidth,.28,TOILET_LAYOUT.privacyDepth,
    mosaicMaterial,toiletPrivacy);
  toiletPrivacy.enabled=false;
  });

  // H1: the original bookcase is a hidden prefab template, not free furniture.
  // Purchased instances clone this complete shelf, including physical books.
  withDecor('bookcase',()=>{
    box('bookcase back',0,1.03,-.15,1.04,1.95,.13,M.wood);
    box('bookcase left side',-.48,1.03,0,.085,1.95,.53,M.paleWood);
    box('bookcase right side',.48,1.03,0,.085,1.95,.53,M.paleWood);
    box('bookcase top',0,2.01,0,1.04,.10,.54,M.paleWood);
    box('bookcase bottom',0,.09,0,1.04,.13,.54,M.paleWood);
    for(const y of [.53,1.06,1.59])
      box('bookcase shelf',0,y,0,1.01,.075,.52,M.paleWood);
    const bookColors=[M.mint,M.pink,M.yellow,M.blue,M.peach,M.green,M.cream];
    for(let row=0;row<3;row++)for(let i=0;i<7;i++){
      const x=-.36+i*.12,y=.30+row*.53;
      box('bookcase story '+row+' '+i,x,y,.025,.095,.34+(i%3)*.025,.30,
        bookColors[(row*3+i)%bookColors.length]);
    }
  });
  // H2: original procedural console; template is hidden until the user buys it.
  withDecor('music',()=>{
    box('music cabinet',0,.60,0,.92,1.04,.50,M.wood);
    box('music face',0,.65,.258,.84,.87,.025,M.darkGreen);
    box('music display',0,.93,.279,.38,.18,.035,M.mint);
    box('music dial',0,.72,.286,.12,.12,.035,M.cream);
    for(const x of [-.30,.30]){
      box('music speaker '+x,x,.49,.281,.33,.37,.038,M.green);
      box('music speaker center '+x,x,.49,.309,.17,.17,.018,M.blue);
    }
    box('music shelf',0,.085,0,.97,.13,.55,M.paleWood);
    box('music top',0,1.17,0,1,.10,.56,M.paleWood);
  });
  // Potted plant, decorations and an oversized welcoming mat.
  withDecor('plant',()=>{
    cylinder('plant pot',4.19,.30,3.22,.58,.63,.58,M.rust);
    cylinder('plant stem',4.19,.78,3.22,.10,.70,.10,M.darkGreen);
    ball('leaf crown',4.20,1.27,3.2,1.02,.94,.91,M.leaf);
    ball('plant leaf',3.93,1.10,3.08,.62,.63,.6,M.leaf2);
    ball('plant leaf',4.45,1.38,3.42,.65,.74,.51,M.green);
  });
  // New prefab templates remain empty; modelKey builds the geometry only
  // for a purchased or staged object and never for existing save fixtures.
  for(const prefabId of PROCEDURAL_NEW_PREFABS)
    withDecor(prefabId,()=>{
      // A visible fallback when a decorative Meshy GLB cannot load offline.
      if(prefabId.startsWith('mesh')){
        const wide=prefabId==='meshlarge'?1.7:prefabId==='meshwall'?1.22:.52;
        const height=prefabId==='meshtall'?1.6:prefabId==='meshwall'?.85:.5;
        box('Meshy decor fallback '+prefabId,0,
          prefabId==='meshwall'?1.65:height*.5,0,wide,height,.22,M.paleWood);
      }
    });
  box('entry mat',-.65,.042,3.45,1.45,.012,.60,M.mint);
  // Instantiate extra purchased decor from saved v1 furniture instances.
  updateDecorNodes();

  // Original reusable 0.5a rigs. Keep all existing motion/interaction pivot references.
  const rigContext={pc,root:app.root,ball,box,cylinder,mat,materials:M};
  // Furniture publishes its own physical seat dimensions/placement.
  // Future armchairs and couch variants register the same metadata and
  // reuse this controller: no per-sofa adjustments of the avatar's Y.
  const makeSofaSeat=(instanceId=null,romanticSlot=null,options)=>{
    // The same skinned-seat contact solver now handles single-seat furniture.
    if(purchasedSeatPrefab(game.world,instanceId))
      return purchasedSeatSurface(game.world,instanceId,options);
    const center=furniturePoint(game.world,'sofa',
      {x:SOFA_LAYOUT.x,z:SOFA_LAYOUT.z},instanceId);
    const instance=furnitureInstance(game.world,'sofa',instanceId);
    if(!center||!instance)return null;
    const pair=romanticSlot===0||romanticSlot===1;
    return seatSlot(createSeatSurface({
      id:'living-sofa',origin:{x:center.x,y:0,z:center.z},
      yaw:SOFA_POSE.yaw-instance.yaw,width:SOFA_LAYOUT.seatWidth,depth:SOFA_LAYOUT.seatDepth,
      seatHeight:SOFA_LAYOUT.seatCenterY+SOFA_LAYOUT.seatHeight/2,
      floorY:0,slots:pair?2:1,sideMargin:pair?.63:.35,
      backClearance:.10,approachGap:.50
    }),pair?romanticSlot:0);
  };
  let alexSeatInstanceId=null,alexSeatSlot=null;
  let livingSofaSeat=makeSofaSeat();
  let miraSeatInstanceId=null,miraSeatSlot=null,miraSupport=null;
  refreshSofaSeat=()=>{
    livingSofaSeat=makeSofaSeat(alexSeatInstanceId,alexSeatSlot);
    miraSupport=miraSeatInstanceId?makeSofaSeat(miraSeatInstanceId,miraSeatSlot):null;
  };
  const alexRig=createCharacterRig(rigContext,'alex');
  const miraRig=createCharacterRig(rigContext,'mira');
  // Visual-only experimental Alex skin. The procedural rig and every action
  // controller remain authoritative; any GLB error falls back immediately.
  const liveFridgeLayout=()=>fixtureContactLayout(game.world,'fridge',FRIDGE_LAYOUT);
  const meshyAlex=createMeshyVisual({pc,app,rig:alexRig,
    partnerAvatar:miraRig.avatar,
    footIK:seatIKEnabled,footPlant:seatFootPlantEnabled,
    fridgeLayout:liveFridgeLayout,onStatus:(status,error)=>{
    if(status==='ready'||status==='error')loadingProgress.finish('alex',status==='ready');
    if(error)console.warn('Meshy visual unavailable',error);
  }});
  const meshyMira=createMiraMeshyVisual({pc,app,rig:miraRig,
    partnerAvatar:alexRig.avatar,
    fridgeLayout:liveFridgeLayout,onStatus:(status,error)=>{
    if(status==='ready'||status==='error')loadingProgress.finish('mira',status==='ready');
    if(error)console.warn('Meshy Mira visual unavailable',error);
  }});
  // A small original 3D smartphone is held near the existing right-hand pivot.
  // Create it AFTER Meshy captures legacy renderers, so it stays visible even
  // with imported skinned visuals; no collider or gameplay state is introduced.
  const phoneMeshes={},phoneReveal={alex:0,mira:0};
  for(const [id,rig] of [['alex',alexRig],['mira',miraRig]]){
    const phone=new pc.Entity('Phone held by '+id);
    rig.elbowPivot[1].addChild(phone);
    phone.setLocalPosition(0,-.245,.17);
    phone.setLocalEulerAngles(-24,0,14);
    box('Phone back '+id,0,0,0,.145,.265,.040,M.dark,phone);
    box('Phone lit screen '+id,0,0,.025,.118,.231,.012,M.mint,phone);
    phone.enabled=false;phoneMeshes[id]=phone;
  }
  updatePhoneProps=id=>{
    for(const [key,phone] of Object.entries(phoneMeshes)){
      phone.enabled=key===id;phoneReveal[key]=0;
      phone.setLocalScale(.06,.06,.06);
    }
  };
  updatePhoneProps(careerPhone.isOpen()?game.selectedSim:null);
  const animationStates={alex:createAnimationState(),mira:createAnimationState()};
  const initialLegacySofaState=id=>{
    const restored=restoredTvSeat(game.world,getActor(game,id)?.action)||restoredSharedTvSeat(game,id);
    const a=getActor(game,id)?.action;
    if(a?.id==='dining'&&a.diningStage==='eating'&&a.phase==='using'&&a.portionTaken)
      return {progress:Math.min(1,a.elapsed/3)};
    return restored?{progress:restored.progress}:createSofaTransition();
  };
  const sofaStates={alex:initialLegacySofaState('alex'),mira:initialLegacySofaState('mira')};
  const benchVisualTargets={alex:null,mira:null};
  if(furnitureVisualMode==='qa')window.__LifeSimOutdoorSeatQA=(id='alex')=>({progress:sofaStates[id].progress,target:benchVisualTargets[id],action:getActor(game,id).action?.id,position:{...(id==='alex'?display:miraDisplay)}});
  // F4F.1: entirely cosmetic chair draw-out. Keep the selected table/seat
  // through the reverse stand-up animation, but never persist a moved chair.
  const diningVisual={alex:null,mira:null};
  let drawnDiningChairs=new Set();
  const diningVisualFor=(id,action)=>{
    if(action?.targetInstanceId?.startsWith('out-')){
      diningVisual[id]=null;
      return null;
    }
    if(action?.id==='dining'&&action.phase==='using'&&action.diningStage==='eating'){
      const previous=diningVisual[id];
      if(!previous||previous.tableId!==action.targetInstanceId||
         previous.chairId!==action.diningSeatInstanceId){
        const approach=diningSeatApproach(game.world,action.targetInstanceId,
          action.diningSeatInstanceId);
        diningVisual[id]=approach?{
          tableId:action.targetInstanceId,chairId:action.diningSeatInstanceId,
          side:approach.side,
          maxPull:diningChairPullLimit(game.world,action.targetInstanceId,
            action.diningSeatInstanceId)
        }:null;
      }
    }
    return diningVisual[id];
  };
  const renderDiningChairOffsets=()=>{
    const changed=new Set();
    if(!furnishMode)for(const id of HOUSEHOLD_IDS){
      const visual=diningVisual[id],progress=sofaStates[id].progress;
      if(!visual||progress<=0)continue;
      const item=game.world.furniture.instances.find(x=>x.instanceId===visual.chairId&&
        x.prefabId==='chair'&&x.location==='home');
      const node=item&&decorNodes.get(item.instanceId);
      if(!node)continue;
      const offset=diningChairPullOffset(progress,visual.maxPull);
      const q=rotateLocal(0,offset,item.yaw);
      node.setPosition(item.x+q.x,0,item.z+q.z);
      changed.add(item.instanceId);
    }
    for(const id of drawnDiningChairs)if(!changed.has(id)){
      const item=game.world.furniture.instances.find(x=>x.instanceId===id&&x.location==='home');
      const node=decorNodes.get(id);
      if(item&&node)node.setPosition(item.x,0,item.z);
    }
    drawnDiningChairs=changed;
  };
  // R5c seat slots outlive consent while Meshy physically stands up.
  const romanticSofaSlots={alex:null,mira:null};
  // The last used sofa remains the visual target while standing up.
  const sofaVisualTargets={alex:null,mira:null};
  const bedStates={alex:createBedTransition(),mira:createBedTransition()};
  // Retain the selected mattress through the physical climb-down animation.
  const bedVisualTargets={alex:null,mira:null};
  const showerStates={alex:createShowerTransition(),mira:createShowerTransition()};
  const toiletStates={alex:createToiletTransition(),mira:createToiletTransition()};
  const {avatar,torso,leftEye,rightEye,legPivot,armPivot,snack,book,selected:alexSelected}=alexRig;
  const {avatar:miraAvatar,torso:miraTorso,leftEye:miraLeftEye,rightEye:miraRightEye,
    legPivot:miraLegPivot,armPivot:miraArmPivot,snack:miraSnack,book:miraBook,
    selected:miraSelected}=miraRig;
  // F4F: simple original tableware, visible only for a verified seated meal.
  const diningDishes=Object.create(null);
  function diningDish(id){
    if(!diningDishes[id]){
      const plate=cylinder('F4F plate '+id,0,.79,0,.34,.024,.34,M.white);
      const food=ball('F4F meal '+id,0,.84,0,.23,.075,.18,M.yellow);
      plate.enabled=false;food.enabled=false;diningDishes[id]={plate,food};
    }
    return diningDishes[id];
  }
  // Shared world-space carry presentation works with both character skins.
  const presentedDishes=new Map(),carryArms=new Map();
  function plateHeight(id,y){
    const table=game.world.furniture.instances.find(i=>i.instanceId===id);
    const node=table&&decorNodes.get(id);
    return (node&&meshyFurniture.hasModel(node)?ofInteriorDiningPlateY(table.itemDefinitionId):null)??y;
  }
  function bindDish(id,s){
    if(s?.kind==='meal'){
      const {frame}=s;
      frame.plate.y=plateHeight(frame.targetId,frame.plate.y);
      frame.present=position=>presentedDishes.set(id,{target:frame.targetId,seat:frame.seatId,position});
    }
    return s;
  }
  const cookedCarry=Object.fromEntries(HOUSEHOLD_IDS.map(id=>{
    const tray=cylinder('F4G.2 tray '+id,0,0,0,.37,.045,.30,M.white);
    const food=ball('F4G.2 food '+id,0,0,0,.24,.09,.22,M.yellow);
    tray.enabled=false;food.enabled=false;
    return [id,{tray,food}];
  }));
  const reactionBadges=createReactionBadges($('reaction-layer'));
  const reactionRigs={alex:alexRig,mira:miraRig};
  // CAS-01.7: two original low-cost scene stand-ins (not new rigs or actors).
  const casFigures=new Map(),casMaterials=[mat('#608b90'),mat('#ba8a70')];
  const casCarryProps=new Map(),casCarePresentation=new Map(),casCareFrames=new Map(),casDryTravel=new Map();
  const casSleepZzz=new Map(),casHeldScenePose=new Map();
  function casLandWalking(id,actor){
    const s=game.additionalSocial,w=game.careerSystem?.byResident?.[id]?.currentShift?.phase;
    return actor?.action?.phase==='walking'||actor?.action?.id==='swim'&&actor.action.stage==='approaching'||
      s?.phase==='walking'&&(s.initiator===id||s.partner===id)||w==='departing';
  }
  function recordCasTravel(seconds){
    for(const [id,travel] of casDryTravel)travel.record(residentScenePose(game,id),casLandWalking(id,getActor(game,id)),seconds);
  }
  function casPropsFor(id){
    let prop=casCarryProps.get(id);
    if(!prop){
      prop={book:box('CAS carried book '+id,0,0,0,.27,.055,.20,M.blue),
        tray:cylinder('CAS carried plate '+id,0,0,0,.37,.025,.32,M.white),
        food:ball('CAS carried food '+id,0,0,0,.23,.075,.18,M.yellow)};
      prop.book.enabled=prop.tray.enabled=prop.food.enabled=false;
      casCarryProps.set(id,prop);
    }
    return prop;
  }
  function syncCasCarry(id,anchor){
    if(!anchor&&!casCarryProps.has(id))return;
    const prop=casPropsFor(id);
    prop.book.enabled=anchor?.kind==='book';prop.tray.enabled=prop.food.enabled=anchor?.kind==='meal';
    if(!anchor)return;
    const width=Math.max(.18,Math.min(.46,anchor.span+.065));
    prop.book.setPosition(anchor.x,anchor.y,anchor.z);prop.book.setLocalEulerAngles(0,anchor.yaw,0);prop.book.setLocalScale(width,.055,.20);
    prop.tray.setPosition(anchor.x,anchor.y,anchor.z);prop.tray.setLocalEulerAngles(0,anchor.yaw,0);prop.tray.setLocalScale(width,.025,.32);
    prop.food.setPosition(anchor.x,anchor.y+.065,anchor.z);
  }
  let a5World=null,a5WorldLoading=false,a5WorldInitError=null;
  const casStartupIds=residentCasSceneIds(game).filter(id=>residentCasAppearance(game,id));
  casStartupPending=casStartupIds.length>0;
  const casStartupAssets=new Map();
  const onCasStartupAsset=e=>{const d=e.detail;if(casStartupPending&&d?.type==='cas-asset-progress'&&typeof d.key==='string')casStartupAssets.set(d.key,d)};
  window.addEventListener('cas-world-asset-progress',onCasStartupAsset);
  // QA only: remember the authoritative input of the exact render update.
  const casFrameInputs=new URLSearchParams(location.search).get('furniture')==='qa'?new Map():null;
  let casFrameSequence=0;
  const a5WorldEnabled=true;
  // Bind the existing G2 contact controller to the actual reserved seat, not
  // the TV, shelf or table. Reading's native non-walking seat phases share it.
  function addressedTvVisualAction(id){
    const plan=liveAddressedTv(game),seatId=plan?.places?.[id]?.seatId;
    return seatId?{id:'tv',phase:'using',watchSeatInstanceId:seatId,targetInstanceId:plan.tvId,elapsed:game.additionalSocial.elapsed}:null;
  }
  function casSeatContact(action){
    if(!action)return null;
    const diningSeat=action.phase==='using'&&action.id==='dining'&&action.diningStage==='eating'?action.diningSeatInstanceId:null;
    const readingSeat=readingIsSeated(action)?action.readingSeatInstanceId:readingStage(action)==='standing'?action.readingSeatInstanceId:null;
    const tvSeat=action.phase==='using'&&action.id==='tv'?action.watchSeatInstanceId:null;
    const seatId=diningSeat||readingSeat||tvSeat||(action.phase==='using'&&['sofa','seat'].includes(action.id)?action.targetInstanceId:null);
    const benchSeat=action.phase==='using'&&action.id==='bench'?action.targetInstanceId:null;
    const target=benchSeat||seatId;
    const seat=target?(target.startsWith('out-')?outdoorBenchSurface(game.world,target):makeSofaSeat(target,null,{casContact:true})):null;
    const contact=seat?{seat,targetId:target,elapsed:action.elapsed,duration:ACTIONS[action.id]?.duration,mixamoSeat:!diningSeat&&!readingSeat&&['sofa','seat','bench','tv'].includes(action.id)?action.id:null}:null;
    if(contact&&readingSeat){
      const stage=readingStage(action),step=action.readingStepElapsed??0;
      // Use the canonical reading substage rather than the benefit-only elapsed.
      // Same G2 contact envelope: enter 0→1, hold, exit 1→0.
      return {...contact,elapsed:stage==='sitting'?Math.min(3,step*.5):
        stage==='standing'?6+Math.min(3,step/5.4*3):3,duration:9};
    }
    return contact;
  }
  // One shared lazy initialization; explicit studio entry can retry a failed metadata fetch.
  function ensureA5World(){
    if(a5World)return Promise.resolve(a5World);
    if(a5WorldLoading)return a5WorldLoading;
    a5WorldInitError=null;
    a5WorldLoading=import('../a5-preview/world-g2-runtime-phase.mjs?mob=2e-recovery1-skin1').then(m=>m.createWorldRuntime(app)).then(r=>{a5World=r;if(new URLSearchParams(location.search).get('furniture')==='qa')window.__A5World={stats:()=>r.stats(),distinctBones:()=>r.distinctBones(),locomotionTrace(id){const input=casFrameInputs.get(id),rig=r.locomotionTrace(id);return input&&rig?{input,rig,paused:game.paused,speed:game.speed,minutes:game.minutes}:null;},careFrame(id){const input=casFrameInputs.get(id),rig=r.stats().find(v=>v.id===id);return input&&rig?{input,rig,currentPosition:residentScenePose(game,id),paused:game.paused,currentAction:getActor(game,id)?.action?.id??null,privacy:this.carePrivacy(id)}:null;},carePrivacy:id=>({node:casFigures.get(id)?.enabled??false,tagHidden:casTags.get(id)?.hidden??true,shower:showerPrivacy.enabled,toilet:toiletPrivacy.enabled}),snapshot:()=>JSON.parse(JSON.stringify(game)),sleepEyeStatus:id=>r.sleepEyeStatus(id),sleepQuilt(id){const c=casCareFrames.get(id);return c?.kind==='bed'?{targetId:c.targetId,...meshyFurniture.casBedCoverStatus(decorNodes.get(c.targetId),c.slot)}:null;},bedQuilt:(id,slot)=>meshyFurniture.casBedCoverStatus(decorNodes.get(id),slot),bedBeddingFit:id=>meshyFurniture.bedBeddingFitStatus(decorNodes.get(id)),moodFrame:id=>moodFrames.get(id)??null,focusMood(id,yaw=30,distance=7,pitch=32){const h=r.headPosition(id);if(!h?.visible||!h.position||![h.position.x,h.position.y,h.position.z,yaw,distance,pitch].every(Number.isFinite)||distance<=0||pitch<6||pitch>85)return false;cameraFocus=null;setView({centerX:h.position.x,centerY:h.position.y,centerZ:h.position.z,yaw,pitch,distance});return true;},facingFrame(id){const p=id==='alex'?avatar:id==='mira'?miraAvatar:null;const f=p?.getRotation().transformVector(new pc.Vec3(0,0,1));return {yaw:f?Math.atan2(f.x,f.z)*180/Math.PI:r.facingYaw(id),target:standingSocialYaw(game,id)};},focusResident(id){const actor=getActor(game,id),p=poolSwimVisualFrame(game.world,actor?.action)||residentScenePose(game,id);if(!p)return false;cameraFocus=null;setView({centerX:p.x,centerY:.6,centerZ:p.z,yaw:30,pitch:32,distance:5.5});return true;},focusSeat(id){const action=getActor(game,id)?.action||addressedTvVisualAction(id),contact=casSeatContact(action),seat=contact?.seat;if(!seat)return false;cameraFocus=null;setView({centerX:seat.contact.x,centerY:.95,centerZ:seat.contact.z,yaw:seat.yaw+25,pitch:32,distance:5.5});return true;}};}).catch(e=>{a5WorldInitError=String(e);console.warn('A5_WORLD_INIT',a5WorldInitError);return null;}).finally(()=>{a5WorldLoading=false});
    return a5WorldLoading;
  }
  function syncCasFigures(dt,rawDt=dt){
    const paused=game.paused||world03MapPause||world03VisualFault||casCreation?.isOpen()||casStartupPending||furnishMode||buildMode||outdoorMode||dialogueNeedsDecision(game)||careerPhone.interviewNeedsDecision()||shiftSummary.isOpen()||document.hidden;
    if(a5WorldEnabled&&!a5World&&!a5WorldLoading&&!a5WorldInitError&&(residentCasSceneIds(game).some(id=>residentCasAppearance(game,id))||studioEnabled&&casCreation?.isOpen()))void ensureA5World();
    const ids=residentCasSceneIds(game),present=new Set(ids);
    for(const [id,node] of casFigures)if(!present.has(id)){
      a5World?.remove(id);casFrameInputs?.delete(id);casCarePresentation.delete(id);casCareFrames.delete(id);casDryTravel.delete(id);moodFrames.delete(id);node.destroy();casFigures.delete(id);casTags.get(id)?.remove();casTags.delete(id);
      casSleepZzz.get(id)?.remove();casSleepZzz.delete(id);casHeldScenePose.delete(id);
      carryArms.delete(id);
      const props=casCarryProps.get(id);if(props)for(const part of Object.values(props))part.destroy();casCarryProps.delete(id);
    }
    ids.forEach((id,index)=>{
      let node=casFigures.get(id);
      if(!node){
        node=new pc.Entity('CAS resident '+id);app.root.addChild(node);
        cylinder('CAS body '+id,0,1.08,0,.48,.82,.34,casMaterials[index%2],node);
        ball('CAS head '+id,0,1.67,0,.43,.43,.43,M.skin,node);
        box('CAS legs '+id,0,.41,0,.34,.72,.30,M.trousers,node);
        casFigures.set(id,node);
        const tag=document.createElement('button');tag.type='button';tag.className='cas-scene-tag mood-orbit';
        tag.dataset.residentId=id;
        tag.append($('mood-orbit').querySelector('svg').cloneNode(true));
        tag.setAttribute('aria-label','Взаимодействовать с '+residentDisplayName(game,id)+' в 3D-сцене');
        tag.addEventListener('click',()=>{if(activeHudResident()===id)return;openRelationshipCard(id);});
        casSceneTags.append(tag);casTags.set(id,tag);
        // Same lightweight, noninteractive glyph and CSS as the originals.
        const zzz=document.createElement('span');zzz.id='sleep-zzz-'+id;
        zzz.className='sleep-zzz';zzz.setAttribute('aria-hidden','true');
        zzz.textContent='Zzz';zzz.hidden=true;
        $('sleep-zzz-alex').parentElement.append(zzz);casSleepZzz.set(id,zzz);
      }
      const actor=getActor(game,id);
      let motion=a5WorldMotion(game,id,actor);
      bindDish(id,motion?.special);
      const sharedStand=sharedTvStandingPose(game,id);
      if(sharedStand)motion={clip:A5_MOTION_CLIPS.idle,yaw:sharedStand.yaw};
      if(motion&&storageGraspProfile(id,actor?.action))motion={...motion,clip:A5_MOTION_CLIPS.idle,storageContact:true};
      if(!casCarePresentation.has(id))casCarePresentation.set(id,createA5CarePresentation());
      const care=casCarePresentation.get(id).sample(game.world,actor?.action,dt,paused);
      if(care){
        casCareFrames.set(id,care);
        motion={clip:care.walk?A5_MOTION_CLIPS.walk:A5_MOTION_CLIPS.idle,care,yaw:care.pose?.yaw,...(care.kind==='bed'?{special:{kind:'bed',frame:care.frame,sleeping:care.sleeping,sleepSeconds:care.sleepSeconds,progress:care.progress,exitFromSleep:care.exitFromSleep===true}}:{})};
      }else casCareFrames.delete(id);
      const dryPose=residentScenePose(game,id);
      const swimFrame=dryPose?poolSwimVisualFrame(game.world,getActor(game,id)?.action):null;
      const pose=dryPose?(motion?.care?.pose||physicalPairFrame(game,id)?.pose||swimFrame||dryPose):null;
      const action=actor?.action||addressedTvVisualAction(id),contact=casSeatContact(action);
      if(!casDryTravel.has(id))casDryTravel.set(id,createA5DryTravel());
      const travelState=casDryTravel.get(id),walking=casLandWalking(id,actor);
      const free=pose===dryPose&&pose&&!contact&&!motion?.care&&!motion?.special&&(!motion?.clip||motion.locomotion);
      const travel=free?travelState.sample(dryPose,walking,dt,paused,rawDt):null;
      if(!free)travelState.reset(dryPose,walking);
      const rendered=travel||pose;
      node.enabled=Boolean(pose)&&!motion?.care?.private&&!buildMode&&!furnishMode&&!outdoorMode;
      const held=care?.kind==='bed'&&care.sleeping===true&&care.progress===1;
      const previous=casHeldScenePose.get(id);
      const sameHeld=held&&previous&&previous.x===pose?.x&&previous.y===pose?.y&&
        previous.z===pose?.z&&previous.yaw===pose?.yaw&&previous.pitch===pose?.pitch&&previous.roll===pose?.roll;
      if(held&&pose)casHeldScenePose.set(id,pose);else casHeldScenePose.delete(id);
      // The parent scene node also owns the skinned wrapper. Do not dirty
      // its identical static bed transform every render during full hold.
      if(pose&&!sameHeld){
        node.setPosition(rendered.x,motion?.care?.pose?.y??swimFrame?.y??(residentAtHome(game,id)?lotActorHeight(game.world,rendered):0),rendered.z);
        // Temporary CAS stand-ins share the canonical music phase/pose.
        // Rotate the display only; never move the simulation/collision root.
        const action=getActor(game,id)?.action;
        const frame=motion?.sway||(!a5World&&action?.id==='music'?musicMovementFrame(action):null);
        node.setLocalEulerAngles(motion?.care?.pose?.pitch??swimFrame?.pitch??0,motion?.care?.pose?.yaw??swimFrame?.yaw??frame?.spineTwist??0,motion?.care?.pose?.roll??frame?.torsoRoll??0);
      }
      const tag=casTags.get(id);
      // The visible glyph uses this actor's mood, never the active HUD actor.
      const tone=moodTone(actor?.mind?.mood?.value);
      if(tag.dataset.mood!==tone.id){
        tag.dataset.mood=tone.id;
        tag.style.setProperty('--mood-tone',tone.color);
      }
      const hidden=!node.enabled||sleepZzzVisible(actor);
      if(tag.hidden!==hidden)tag.hidden=hidden;
      if(a5World){
        a5World.update(id,node,rendered,getActor(game,id),residentCasAppearance(game,id),paused,dt,casSeatContact(action),motion,travel);
        const transfer=cookedTransfer(actor?.action);
        syncCasCarry(id,node.enabled&&!transfer?a5World.carryAnchor(id):null);
        if(casFrameInputs){
          const actual=node.getPosition();
          casFrameInputs.set(id,{sequence:++casFrameSequence,dt,paused,minutes:game.minutes,travel,position:dryPose?{x:dryPose.x,z:dryPose.z}:null,
            projected:rendered?{x:rendered.x,z:rendered.z}:null,node:{x:actual.x,z:actual.z},
            action:actor?.action?.id??null,care:care?{kind:care.kind,exiting:!!care.exiting,private:!!care.private,targetId:care.targetId??null,sleepSeconds:care.sleepSeconds??null,progress:care.progress??null,exitFromSleep:care.exitFromSleep===true}:null});
        }
      }
    });
  }
  const moodOrbit=$('mood-orbit');
  const moodFrames=new Map();
  // Project after pose, camera movement and post-update joint controllers.
  function projectMood(id,tag,head,radius,limits){
    const p=head?.getPosition?.()??head;
    if(!p||![p.x,p.y,p.z].every(Number.isFinite)){tag.hidden=true;if(casFrameInputs)moodFrames.set(id,{hidden:true,reason:'invalid-head'});return;}
    const centre=new pc.Vec3(p.x,p.y,p.z);
    const top=camera.getRotation().transformVector(new pc.Vec3(0,radius,0)).add(centre);
    const projected=camera.camera.worldToScreen(centre),crown=camera.camera.worldToScreen(top);
    const pos=moodHeadOrbitPoint(projected,crown,camera.camera.viewMatrix.transformPoint(centre),canvas.clientWidth,canvas.clientHeight,limits);
    tag.hidden=!pos;
    if(pos){tag.style.left=pos.x+'px';tag.style.top=pos.y+'px';}
    if(casFrameInputs)moodFrames.set(id,{head:{x:p.x,y:p.y,z:p.z},screen:{x:projected.x,y:projected.y},crown:{x:crown.x,y:crown.y},point:pos,hidden:tag.hidden,viewport:{width:canvas.clientWidth,height:canvas.clientHeight},camera:{yaw:view.yaw,distance:view.distance},viewZ:camera.camera.viewMatrix.transformPoint(centre).z,reason:pos?null:'clipped'});
  }
  app.on('prerender',()=>{
    if(studioSuspended)return;
    const active=activeHudResident(),rig=reactionRigs[active],mesh=active==='alex'?meshyAlex:meshyMira;
    const blocked=buildMode||furnishMode||outdoorMode;
    if(!sceneActor(active)||!rig||blocked||showerStates[active]?.active||toiletStates[active]?.active||
      !workPresenceView(residentWorkPhase(game,active)).overlayVisible||reactionBadges.count()>0){
      moodOrbit.hidden=true;moodFrames.delete(active);
    }else{
      const head=mesh.moodHead||rig.head;
      projectMood(active,moodOrbit,head,mesh.moodHead ? .43 : .34);
    }
    for(const [id,tag] of casTags){
      const node=casFigures.get(id);
      const suppressed=!node?.enabled||blocked||!workPresenceView(residentWorkPhase(game,id)).overlayVisible||casCareFrames.get(id)?.private;
      const sleeping=sleepZzzVisible(getActor(game,id),suppressed);
      const zzz=casSleepZzz.get(id);
      if(suppressed){tag.hidden=true;if(zzz)zzz.hidden=true;if(casFrameInputs)moodFrames.set(id,{hidden:true,reason:'not-present-or-private'});continue;}
      const actual=a5World?.headPosition(id);
      const fallback=node.findByName('CAS head '+id);
      const head=actual?.position??(actual?.visible?null:fallback);
      if(sleeping){
        tag.hidden=true;
        if(casFrameInputs)moodFrames.set(id,{hidden:true,reason:'sleep'});
        if(zzz)projectSleepZzz(zzz,head,.56,true);
      }else{
        if(zzz)zzz.hidden=true;
        projectMood(id,tag,head,actual?.visible ? .43 : .30,{top:70,bottom:170});
      }
    }
  });
  const sleepZzz=Object.fromEntries(HOUSEHOLD_IDS.map(id=>[id,$('sleep-zzz-'+id)]));
  function projectSleepZzz(el,head,height,cameraUp=false){
    const p=head?.getPosition?.()??head;
    if(!p||![p.x,p.y,p.z].every(Number.isFinite)){el.hidden=true;return;}
    const point=new pc.Vec3(p.x,p.y,p.z);
    // CAS uses camera-up rather than a world-Y offset so the label remains
    // above the actual animated head even when the camera is overhead.
    if(cameraUp)point.add(camera.getRotation().transformVector(new pc.Vec3(0,height,0)));
    else point.y+=height;
    const pos=camera.camera.worldToScreen(point);
    const shown=camera.camera.viewMatrix.transformPoint(point).z<0&&
      pos.x>=15&&pos.x<=canvas.clientWidth-15&&pos.y>=45&&pos.y<=canvas.clientHeight-95;
    if(el.hidden===shown)el.hidden=!shown;
    if(shown){
      const x=Math.round(pos.x)+'px',y=Math.round(pos.y)+'px';
      if(el.style.left!==x)el.style.left=x;if(el.style.top!==y)el.style.top=y;
    }
    const play=game.paused?'paused':'running';
    if(el.style.animationPlayState!==play)el.style.animationPlayState=play;
  }
  let feedbackRoot=game;
  // Water drops are local to the physical shower, including all quarter turns.
  const showerOrigin=ORIGINAL_FURNITURE.find(i=>i.prefabId==='shower');
  const showerNode=decorNodes.get(showerOrigin.instanceId);
  const showerDrops=Array.from({length:9},(_,i)=>{
    const drop=ball('water drop '+i,-4.47+i*.14-showerOrigin.x,2.02,
      2.20+(i%3)*.12-showerOrigin.z,.058,.10,.06,M.blue,showerNode);
    drop.enabled=false;return drop;
  });
  const ACTOR_POSES = {
    hobby: {x:0,y:0,z:.92,pitch:0,yaw:180},
    sofa:   SOFA_POSE,
    tv: TV_WATCH_POSE,
    fridge: {x:FRIDGE_LAYOUT.approach.x,y:0,z:FRIDGE_LAYOUT.approach.z,pitch:0,yaw:FRIDGE_FACING_YAW},
    lamp: {x:0,y:0,z:-.90,pitch:0,yaw:0},
    mirror: {x:0,y:0,z:-.88,pitch:0,yaw:0},
    dresser: {x:0,y:0,z:-1.06,pitch:0,yaw:0},
    wardrobe: {x:0,y:0,z:-1.20,pitch:0,yaw:0},
    cook: {x:0,y:0,z:-1.08,pitch:0,yaw:0},
    prep: {x:0,y:0,z:-1.04,pitch:0,yaw:0},
    wash: {x:0,y:0,z:-1.05,pitch:0,yaw:0},
    paint: {x:0,y:0,z:-1.00,pitch:0,yaw:0}
  };
  // Garden sessions already have validated saved physical approach positions.
  // Never apply legacy indoor stand migration to an active garden session.
  if(!independentRuntime()){
  if(game.action?.phase==='using'&&game.action.id!=='garden') {
    const dest=game.action.id==='bed'
      ?bedDestinationFor(game,'alex',game.action.targetInstanceId):
      game.action.id==='tv'&&game.action.watchSeatInstanceId
        ?furnitureActionApproach(game.world,'sofa',game.action.watchSeatInstanceId):
      game.action.id==='hobby'&&game.action.readingSeatInstanceId
        ?furnitureActionApproach(game.world,'sofa',game.action.readingSeatInstanceId):
      game.action.id==='dining'
        ?(game.action.diningStage==='eating'
          ?diningSeatApproach(game.world,game.action.targetInstanceId,game.action.diningSeatInstanceId)
          :furnitureActionApproach(game.world,'fridge')):
      game.action.id==='cook'
        ?(['taking','toFridge','toFridgeStore','storing'].includes(game.action.cookStage)
          ?furnitureActionApproach(game.world,'fridge')
          :['toPrep','preparing'].includes(game.action.cookStage)
            ?furnitureActionApproach(game.world,'prep',game.action.prepInstanceId)
            :furnitureActionApproach(game.world,'cook',game.action.targetInstanceId)):null;
    const actual=dest||(game.action.id==='bench'
      ?outdoorBenchApproach(game.world,game.action.targetInstanceId)
      :game.action.id==='grill'
        ?(game.action.grillStage==='storing'?furnitureActionApproach(game.world,'fridge'):grillApproach(game.world,game.action.targetInstanceId))
        :furnitureActionApproach(game.world,game.action.id,game.action.targetInstanceId));
    const [x,z]=actual?[actual.x,actual.z]:ACTIONS[game.action.id].location;
    game.position={x,z}; // old v0.1 saves used different stand positions
  }
  game.position=nearestWalkable(game.position,game.world);
  if(game.otherSim.action?.phase==='using'&&game.otherSim.action.id!=='garden') {
    const dest=game.otherSim.action.id==='bed'
      ?bedDestinationFor(game,'mira',game.otherSim.action.targetInstanceId):
      game.otherSim.action.id==='tv'&&game.otherSim.action.watchSeatInstanceId
        ?furnitureActionApproach(game.world,'sofa',game.otherSim.action.watchSeatInstanceId):
      game.otherSim.action.id==='hobby'&&game.otherSim.action.readingSeatInstanceId
        ?furnitureActionApproach(game.world,'sofa',game.otherSim.action.readingSeatInstanceId):
      game.otherSim.action.id==='dining'
        ?(game.otherSim.action.diningStage==='eating'
          ?diningSeatApproach(game.world,game.otherSim.action.targetInstanceId,game.otherSim.action.diningSeatInstanceId)
          :furnitureActionApproach(game.world,'fridge')):
      game.otherSim.action.id==='cook'
        ?(['taking','toFridge','toFridgeStore','storing'].includes(game.otherSim.action.cookStage)
          ?furnitureActionApproach(game.world,'fridge')
          :['toPrep','preparing'].includes(game.otherSim.action.cookStage)
            ?furnitureActionApproach(game.world,'prep',game.otherSim.action.prepInstanceId)
            :furnitureActionApproach(game.world,'cook',game.otherSim.action.targetInstanceId)):null;
    const actual=dest||(game.otherSim.action.id==='bench'
      ?outdoorBenchApproach(game.world,game.otherSim.action.targetInstanceId)
      :game.otherSim.action.id==='grill'
        ?(game.otherSim.action.grillStage==='storing'?furnitureActionApproach(game.world,'fridge'):grillApproach(game.world,game.otherSim.action.targetInstanceId))
        :furnitureActionApproach(game.world,game.otherSim.action.id,game.otherSim.action.targetInstanceId));
    const [x,z]=actual?[actual.x,actual.z]:ACTIONS[game.otherSim.action.id].location;
    game.otherSim.position={x,z};
  }
  game.otherSim.position=nearestWalkable(game.otherSim.position,game.world);
  }
  // Restore saved swim and native fitted kitchen poses even on pause. Seed
  // the real render roots from their existing authoritative pose: when
  // frameAnimDt=0 the display spring intentionally cannot move at all.
  // An absent original rig has only an invisible render transform. Never
  // synthesize a resident/needs/queue or use a different person's position.
  const legacyRigPose=id=>{
    const tv=restoredTvSeat(game.world,getActor(game,id)?.action)||restoredSharedTvSeat(game,id);
    if(tv)return {...tv.pose,roll:0};
    const sharedStand=sharedTvStandingPose(game,id);
    if(sharedStand)return {...sharedStand,roll:0};
    const savedPainter=getActor(game,id);
    if(savedPainter?.action?.id==='paint'&&savedPainter.action.phase==='using'){
      const pose=easelPaintingPose(game.world,savedPainter.action.targetInstanceId,savedPainter.position);
      if(pose)return pose;
    }
    const actor=sceneActor(id),swim=poolSwimVisualFrame(game.world,actor?.action);
    if(swim)return {...swim,roll:0};
    const kitchen=residentAtHome(game,id)?kitchenMotionFrame(game.world,actor):null;
    if(kitchen?.kind==='meal'){
      const visual=diningVisualFor(id,actor.action),progress=sofaStates[id].progress;
      const pose=visual?purchasedDiningSeatPose(game.world,visual.chairId,sofaTransitionPose(sofaStates[id]),
        progress,visual.side,visual.maxPull):outdoorBenchPose(game.world,actor.action.diningSeatInstanceId,progress);
      if(pose)return {...pose,roll:0};
    }
    if(kitchen?.kind==='cook'&&hasFittedCookware(kitchen.frame?.sku)){
      const pose=furniturePose(game.world,'stove',ACTOR_POSES.cook,actor.action.targetInstanceId);
      if(pose)return {...pose,roll:0};
    }
    const standing=nativeStandingKitchenPrefab(kitchen);
    if(standing){
      const pose=furniturePose(game.world,standing,ACTOR_POSES[kitchen.kind],kitchen.frame.targetId);
      if(pose)return {...pose,roll:0};
    }
    const p=residentRenderPoint(game,id,actor?.position);
    return {x:p?.x??0,y:p&&residentAtHome(game,id)?lotActorHeight(game.world,p):0,z:p?.z??0,yaw:0,pitch:0,roll:0};
  };
  const display=legacyRigPose('alex'),miraDisplay=legacyRigPose('mira');
  const dryWalk={
    alex:createLegacyDryWalk('alex',createA5DryTravel()),
    mira:createLegacyDryWalk('mira',createA5DryTravel())
  };
  dryWalk.alex.reset(display);dryWalk.mira.reset(miraDisplay);
  const legacyScenePresence={alex:Boolean(sceneActor('alex')),mira:Boolean(sceneActor('mira'))};
  if(new URLSearchParams(location.search).get('pool')==='qa'){
    // Read-only WebGL QA: assert physical avatar roots against canonical poses.
    const snapshot=(id,rig)=>{
      const actor=getActor(game,id),p=rig.avatar.getPosition();
      return {stage:actor.action?.stage||null,
        pose:poolSwimVisualFrame(game.world,actor.action),
        avatar:{x:p.x,y:p.y,z:p.z},paused:game.paused,
        waterElapsed:actor.action?.waterElapsed??null};
    };
    window.__LifeSimSwimVisualQA=()=>({
      alex:snapshot('alex',alexRig),mira:snapshot('mira',miraRig)
    });
  }
  let facing=0,gait=0,miraFacing=0,miraGait=0,effectTime=0,fridgeOpen=0;
  // Read-only PF-04/A browser timing probe, never active in normal play.
  if(new URLSearchParams(location.search).get('pf-04a')==='qa'){
    window.__LifeSimMealTimingQA=id=>{
      const actor=getActor(game,id),a=actor?.action;
      return {minutes:game.minutes,speed:game.speed,paused:game.paused,
        stage:a?.id==='dining'?a.diningStage:null,elapsed:a?.elapsed??0,
        position:{...actor.position},hunger:actor.needs.hunger,doorOpen:fridgeOpen,
        portions:game.kitchen.prepared.reduce((n,row)=>n+row.portions,0),
        dishes:game.kitchen.dirtyDishes,credits:game.shop.credits,
        receipts:game.financialHistory.entries.length};
    };
  }
  // PF-15: read-only observation of the actual clock and resident state.
  if(new URLSearchParams(location.search).get('pf-15')==='qa'){
    window.__LifeSimSpeedQA=()=>({
      minutes:game.minutes,paused:game.paused,manual:game.speed,
      residents:residentIdsForSimulation(game).map(id=>({
        id,action:getActor(game,id)?.action?.id??null,
        phase:getActor(game,id)?.action?.phase??null,work:residentWorkPhase(game,id)
      })),
      settlements:[...game.careerSystem.settlementIds]
    });
  }
  // PF-04/B read-only QA, available solely in the explicit test URL.
  if(new URLSearchParams(location.search).get('pf-04b')==='qa'){
    window.__LifeSimManualCareQA=id=>{
      const actor=getActor(game,id),a=actor?.action;
      const shower=showerStates[id]?.frame,toilet=toiletStates[id]?.frame;
      return {minutes:game.minutes,speed:game.speed,paused:game.paused,
        id:a?.id??null,phase:a?.phase??null,elapsed:a?.elapsed??0,
        duration:actionDuration(a),needs:{...actor.needs},
        shower:shower?{privacy:shower.privacy,water:shower.water,bathing:shower.bathing}:null,
        toilet:toilet?{privacy:toilet.privacy,relief:toilet.relief,flush:toilet.flush,seated:toilet.seated}:null};
    };
  }
  // PF-05/A read-only browser diagnostics, not part of the ordinary game API.
  if(new URLSearchParams(location.search).get('pf-05')==='qa'){
    window.__LifeSimMirrorQA=(id,instanceId)=>{
      const actor=getActor(game,id),a=actor?.action;
      const glint=decorNodes.get(instanceId)?.findByName('F4E mirror highlight');
      const scale=glint?.getLocalScale();
      return {minutes:game.minutes,paused:game.paused,speed:game.speed,
        id:a?.id??null,phase:a?.phase??null,elapsed:a?.elapsed??0,
        speech:a?.mirrorPractice===true,target:a?.targetInstanceId??null,
        duration:actionDuration(a),label:mirrorActionLabel(a),event:actor.event,
        social:actor.needs.social,fun:actor.needs.fun,xp:actor.skills?.xpById?.charisma||0,
        glint:glint?{enabled:glint.enabled,x:scale.x,y:scale.y}:null};
    };
  }
  const fridgeLeaving={alex:false,mira:false};
  const fridgeWasUsing=Object.fromEntries(HOUSEHOLD_IDS.map(id=>{
    const a=sceneActor(id)?.action;
    return [id,Boolean(a?.phase==='using'&&(a.id==='fridge'||
      a.id==='cook'&&['taking','storing'].includes(a.cookStage)||
      a.id==='grill'&&a.grillStage==='storing'))];
  }));
  const paths={
    alex:{points:null,index:0,id:null},
    mira:{points:null,index:0,id:null}
  };
  const legacyCareGuards={alex:newWalkGuard(),mira:newWalkGuard()};
  const legacyCareOverflow=new Set();
  const autonomyWaitSeconds={alex:0,mira:0};
  const automaticMealReceipts=[],mealHandoffPending=new Set();
  restartAutonomyWait=(id=null)=>{
    if (id){autonomyWaitSeconds[id]=0;mealHandoffPending.delete(id);}
    else{for(const key of HOUSEHOLD_IDS)autonomyWaitSeconds[key]=0;mealHandoffPending.clear();}
  };
  onManualCommandQueued=removed=>{
    if(!removed)return;
    const {residentId,objectId,objectPhase,socialInitiator}=removed;
    if(objectId){
      // Reset stale walking A* state. Keep existing seat/bed/shower/WC
      // transition controllers: their exit animation is a dispatch gate.
      paths[residentId]={points:null,index:0,id:null};
      // Fridge exit needs to complete closing its door before the next route.
      if(objectId==='fridge'&&objectPhase==='using'&&fridgeOpen>.015)
        fridgeLeaving[residentId]=true;
    }
    if(socialInitiator)
      paths[socialInitiator]={points:null,index:0,id:null};
    if(objectId||socialInitiator)restartAutonomyWait(residentId);
  };
  // Failed route searches used to repeat every 0.1s for the same queued
  // head, including up to eight A* social approaches. On mobile this can
  // monopolize the main thread and look like a frozen game.
  const routeRetryAt=new Map(),routeFailures=new Map();
  // QSK-07-B: legacy Alex/Mira canStart(move) can fail before start() and
  // therefore never increment routeFailures. Bound that static A* failure
  // per resident/head in game minutes, using the existing saved review tray.
  const legacyMoveHeadGuards=new Map();
  let socialWalkGuard=newSocialWalkGuard();
  let lastRescueOverflowSeq=null;
  inspectQueueWait=residentId=>{
    const task=pendingActions(game.actionQueues,residentId)[0];
    if(!task)return null;
    if(dialogueNeedsDecision(game))return 'нужно выбрать реплику в незавершённом диалоге';
    if(waitingForPartner(residentId))return waitingForPartner(residentId);
    if(game.paused)return 'игра на паузе';
    if(game.socialAction)return 'выполняется общая встреча (‘'+game.socialAction.phase+'’)';
    if(residentUnavailableForHome(game,residentId))return 'персонаж на работе или возвращается';
    const actor=getActor(game,residentId);
    if(actor?.action)return 'завершается текущее действие';
    if(HOUSEHOLD_IDS.includes(residentId)&&(sofaStates[residentId].progress>0||bedStates[residentId].progress>0||
       showerStates[residentId].active||toiletStates[residentId].active||
       fridgeLeaving[residentId]))return 'завершается анимация выхода из предмета';
    if(task.targetId){
      if(residentUnavailableForHome(game,task.targetId))
        return 'собеседник на работе или возвращается';
      const partner=getActor(game,task.targetId);
      if(partner?.action)return 'собеседник завершает своё действие';
      if((pendingActions(game.actionQueues,task.targetId)[0]?.seq??Infinity)<task.seq)
        return 'у собеседника есть более ранний личный план';
      if(['alex','mira'].includes(task.targetId)&&
        (sofaStates[task.targetId].progress>0||bedStates[task.targetId].progress>0||
         showerStates[task.targetId].active||toiletStates[task.targetId].active||
         fridgeLeaving[task.targetId]))
        return 'собеседник завершает анимацию';
    }
    if(routeFailures.get(task.seq)>=3)
      return 'подход не найден; можно изменить расстановку мебели или убрать это задание';
    if(task.type==='object'&&task.actionId!=='dining'&&
       !furnitureAvailable(game,task.actionId,residentId,task.targetInstanceId))
      return 'нужный предмет сейчас занят или отсутствует';
    if(task.type==='object'&&task.autoTable===true&&
       !nearestAvailableDiningTable(game,residentId))
      return 'нет доступного стола со свободным стулом';
    return null;
  };
  const destination=(id,residentId='alex',targetInstanceId=null,watchSeatInstanceId=null)=>{
    if(id==='swim')return getActor(game,residentId)?.action?.dryApproach||null;
    if(id==='garden')return getActor(game,residentId)?.action?.gardenGoal||
      gardenApproach(game.world,targetInstanceId,getActor(game,residentId)?.position)?.goal||null;
    if(id==='move')return getActor(game,residentId)?.action?.goal||null;
    if(id==='bench')return outdoorBenchApproach(game.world,targetInstanceId);
    if(id==='grill'){
      const a=getActor(game,residentId)?.action;
      return ['toFridgeStore','storing'].includes(a?.grillStage)
        ?furnitureActionApproach(game.world,'fridge')
        :grillApproach(game.world,targetInstanceId);
    }
    if(id==='hobby:toSeat'){
      const reader=getActor(game,residentId);
      return reader?.action?.id==='hobby'
        ?furnitureActionApproach(game.world,'sofa',reader.action.readingSeatInstanceId):null;
    }
    if(id==='hobby:toShelf'||id==='hobby:returnShelf')
      return furnitureActionApproach(game.world,'hobby',targetInstanceId);
    if(id==='cook'){
      const a=getActor(game,residentId)?.action;
      if(!a||['toFridge','taking','toFridgeStore','storing'].includes(a.cookStage))
        return furnitureActionApproach(game.world,'fridge');
      if(['toPrep','preparing'].includes(a.cookStage))
        return furnitureActionApproach(game.world,'prep',a.prepInstanceId);
      return furnitureActionApproach(game.world,'cook',a.targetInstanceId);
    }
    if(id==='dining'){
      const a=getActor(game,residentId)?.action;
      return !a||['toFridge','taking'].includes(a.diningStage)
        ?furnitureActionApproach(game.world,'fridge')
        :diningSeatApproach(game.world,a.targetInstanceId,a.diningSeatInstanceId);
    }
    if(id==='music'){
      const person=getActor(game,residentId);
      if(person?.action?.id==='music'&&
        validMusicListeningSpot(game.world,
          person.action.targetInstanceId,person.action.musicSpot))
        return person.action.musicSpot;
      return chooseMusicListeningSpot(game.world,person.position,targetInstanceId)?.point||null;
    }
    return id==='bed'
      ?bedDestinationFor(game,residentId,targetInstanceId)
      :id==='tv'&&watchSeatInstanceId
        ?furnitureActionApproach(game.world,'sofa',watchSeatInstanceId)
        :furnitureActionApproach(game.world,id,targetInstanceId);
  };
  function buildRoute(id,actorId='alex',targetInstanceId=null,watchSeatInstanceId=null,
    musicPlan=null) {
    const actor=getActor(game,actorId);
    const goal=musicPlan?.point||destination(id,actorId,targetInstanceId,watchSeatInstanceId);
    const points=musicPlan?.path||(goal&&findPath(actor.position,goal,game.world));
    if(!points) return false;
    paths[actorId]={points,index:0,id};
    return true;
  }
  beginAction=(id,automatic=false,actorId=game.selectedSim,fromQueue=false,targetInstanceId=null,
    activityId=null,contentId=null,inventoryItemId=null,recipeId=null,mirrorPractice=false,
    tvTalk=false,paintMode=null,paintExpectedPrice=null,showerSinging=false)=>{
    const actor=getActor(game,actorId);
    if(!ACTIONS[id] || (automatic && !game.autonomy.enabled))return false;
    // Releasing the headless shower action does not immediately clear the
    // physical cubicle: the prior user must finish dressing and exiting first.
    if(id==='toilet'&&HOUSEHOLD_IDS.some(other=>other!==actorId&&toiletStates[other].active)){
      if(!automatic&&!fromQueue)toast('Туалет ещё занят: житель выходит');
      return false;
    }
    if(id==='shower'&&HOUSEHOLD_IDS.some(other=>other!==actorId&&showerStates[other].active)){
      if(!automatic&&!fromQueue)toast('Душевая пока занята: житель выходит');
      return false;
    }
    if(!furnitureAvailable(game,id,actorId,targetInstanceId)){
      if(!automatic&&!fromQueue)toast('Предмет сейчас занят другим жителем');
      return false;
    }
    // Capture an optional fan intent before the ordinary action acquires the TV.
    const fanIntent=id==='tv'&&automatic?sportsAutoIntent(game,actorId):null;
    const watchSeat=id==='tv'?chooseTvSofa(game,actorId,
      resolveActionFurniture(game.world,'tv',targetInstanceId)?.instanceId||'home-tv-1'):null;
    // Music is not a fixed front-facing appliance. Pick a clear A* approach
    // around the player's actual rotated station, and persist the SAME goal.
    const musicPlan=id==='music'
      ?chooseMusicListeningSpot(game.world,actor.position,targetInstanceId):null;
    if((id==='music'&&!musicPlan)||
      !buildRoute(id,actorId,targetInstanceId,watchSeat?.sofaId||null,musicPlan)){
      if(!automatic&&!fromQueue) toast(getActorName(actorId)+' не может добраться до предмета');
      else actor.autonomy.nextAt=game.minutes+15;
      return false;
    }
    const started=chooseResidentAction(game,id,automatic,actorId,targetInstanceId,
      activityId,contentId,musicPlan,inventoryItemId,recipeId,mirrorPractice,tvTalk,paintMode,paintExpectedPrice,showerSinging);
    if(started&&fanIntent)recordSportsAutoStart(game,actorId,fanIntent.matchId,
      actor.action?.targetInstanceId);
    if(started)restartAutonomyWait(actorId);
    return started;
  };

  const beginGardenAction=(actorId,instanceId,actionId,fromQueue=false,automatic=false)=>{
    const actor=getActor(game,actorId);
    if(actor.action||game.socialAction||residentUnavailableForHome(game,actorId)||
      !gardenActionAllowed(game,actorId,instanceId,actionId,{ignoreReservation:fromQueue})){
      if(!fromQueue&&!automatic)toast('Уход за грядкой сейчас недоступен');
      return false;
    }
    const plan=gardenApproach(game.world,instanceId,actor.position);
    if(!plan)return false;
    if(!chooseAction(actor,'garden',automatic))return false;
    actor.action.targetInstanceId=instanceId;
    actor.action.gardenActionId=actionId;
    actor.action.gardenGoal=plan.goal;
    actor.action.gardenPlantedAt=game.world.outdoors.gardens[instanceId]?.plantedAt;
    if(automatic&&!recordResidentGardenStart(game,actorId,instanceId)){
      actor.action=null;return false;
    }
    actor.event=actionId==='water'?'Идёт поливать растение':
      actionId==='inspect'?'Идёт осмотреть растение':
      actionId==='harvest'?'Идёт собирать урожай':
      actionId==='replant'?'Идёт сажать травы заново':'Идёт полюбоваться садом';
    paths[actorId]={points:plan.path,index:0,id:'garden'};
    restartAutonomyWait(actorId);
    return true;
  };
  // LOT-B3: one genuine, timed seat reserved by exact outdoor ID.
  // Uses canonical A*, action simulation and FIFO, never a parallel clock.
  const beginOutdoorBench=(actorId,instanceId,fromQueue=false)=>{
    const actor=getActor(game,actorId);
    if(actor.action||game.socialAction||residentUnavailableForHome(game,actorId)||
      !outdoorBenchAvailable(game,actorId,instanceId)){
      if(!fromQueue)toast('Скамейка занята или персонаж недоступен');
      return false;
    }
    if(!buildRoute('bench',actorId,instanceId)){
      if(!fromQueue)toast('Не получается подойти к скамейке');
      return false;
    }
    if(!chooseAction(actor,'bench',false))return false;
    actor.action.targetInstanceId=instanceId;
    actor.event='Идёт отдыхать на садовой скамейке';
    restartAutonomyWait(actorId);return true;
  };
  const beginOutdoorGrill=(actorId,instanceId,recipeId,fromQueue=false)=>{
    const actor=getActor(game,actorId),point=grillApproach(game.world,instanceId);
    const level=currentSkillLevel(actor?.skills,HOBBY_SKILLS,COOKING_SKILL_ID);
    if(!actor||actor.action||game.socialAction||
      residentUnavailableForHome(game,actorId)||!point||
      !grillAvailable(game,actorId,instanceId)||
      !canGrillRecipe(game.kitchen,recipeId,level)){
      if(!fromQueue)toast('Гриль занят, нет продуктов или рецепт пока недоступен');
      return false;
    }
    if(!buildRoute('grill',actorId,instanceId)){
      if(!fromQueue)toast('Нет маршрута к грилю');
      return false;
    }
    if(!chooseAction(actor,'grill',false))return false;
    actor.action.targetInstanceId=instanceId;
    actor.action.recipeId=recipeId;
    actor.action.grillStage='cooking';
    actor.event='Идёт к грилю: '+grillRecipe(recipeId).label;
    restartAutonomyWait(actorId);return true;
  };
  // Meet beside the other resident at a walkable, reachable point.
  beginSocial=(kind,automatic=false,actorId=game.selectedSim,topic=null,shared=null,branchId=null,fromQueue=false)=>{
    if(residentUnavailableForHome(game,actorId)||
       residentUnavailableForHome(game,actorId==='alex'?'mira':'alex')){
      if(!automatic&&!fromQueue)toast('Один из жителей сейчас на работе');
      return false;
    }
    if(!canStartSocial(game,kind,actorId,automatic)){
      if(!automatic&&!fromQueue)toast('Собеседник занят или разговор уже идёт');
      return false;
    }
    const self=getActor(game,actorId),partnerId=actorId==='alex'?'mira':'alex',
      partner=getActor(game,partnerId);
    if(shared?.mode==='leisure'&&['tv','books','music'].includes(shared.choiceId)){
      if(shared.sportsMatchId&&
        sportsWatchOpportunity(game)?.matchId!==shared.sportsMatchId)return false;
      const plan=shared.choiceId==='tv'
        ?planSharedTv(game,actorId,shared.targetInstanceId||'home-tv-1')
        :planPairedHobby(game,actorId,shared.choiceId,shared.targetInstanceId||null);
      if(!plan)return false;
      const first=plan.places[actorId],second=plan.places[partnerId];
      const a=findPath(self.position,first,game.world);
      const b=findPath(partner.position,second,game.world);
      if(!a||!b||!(shared.choiceId==='tv'
        ?startSharedSocial(game,actorId,first,'leisure','tv',false,plan)
        :startSharedSocial(game,actorId,first,'leisure',shared.choiceId,automatic,plan)))return false;
      paths[actorId]={points:a,index:0,id:'social:'+kind};
      paths[partnerId]={points:b,index:0,id:'social:'+kind};
      restartAutonomyWait();return true;
    }
    // Optional: only the romantic evening can claim TWO walkable spots on an
    // actual table. Other social actions preserve their accepted navigation.
    // R5c prefers two independent sofa spots; R5b.1 table staging is a
    // real-geometry fallback and the original R5a invitation still survives.
    const sofaReservations=new Set();
    for(const id of HOUSEHOLD_IDS){
      const resident=getActor(game,id);
      if(resident.action?.id==='sofa')
        sofaReservations.add(resident.action.targetInstanceId||'home-sofa-1');
      if(resident.action?.watchSeatInstanceId)
        sofaReservations.add(resident.action.watchSeatInstanceId);
      for(const task of pendingActions(game.actionQueues,id))
        if(task.type==='object'&&task.actionId==='sofa')
          sofaReservations.add(task.targetInstanceId||'home-sofa-1');
    }
    const sofaPlan=branchId==='romance.evening'
      ?planRomanticEveningSofa(game.world,self.position,partner.position,findPath,
        {blockedIds:sofaReservations}):null;
    const tablePlan=branchId==='romance.evening'&&!sofaPlan
      ?planRomanticEveningTable(game.world,self.position,partner.position,findPath):null;
    const pairPlan=sofaPlan||tablePlan;
    const offsets=[[.84,0],[-.84,0],[0,.84],[0,-.84],[.62,.62],[-.62,.62],[.62,-.62],[-.62,-.62]];
    const candidates=offsets.map(([dx,dz])=>{
      const goal={x:partner.position.x+dx,z:partner.position.z+dz};
      return {goal,lowerBound:Math.hypot(goal.x-self.position.x,goal.z-self.position.z)};
    }).sort((a,b)=>a.lowerBound-b.lowerBound);
    let best=null,bestLength=Infinity;
    for(const {goal,lowerBound} of candidates){
      // Any path has length >= direct-line distance; later candidates
      // cannot improve a better route if their lower bound is already >=.
      if(lowerBound>=bestLength)break;
      const points=findPath(self.position,goal,game.world);
      if(!points)continue;
      let previous=self.position,len=0;
      for(const point of points){len+=Math.hypot(point.x-previous.x,point.z-previous.z);previous=point;}
      if(len<bestLength){best={goal,points};bestLength=len;}
    }
    if(pairPlan)best={goal:pairPlan.stage.actor,points:pairPlan.actorRoute};
    if(!best){if(!automatic&&!fromQueue)toast('Сейчас не получается подойти к собеседнику');return false;}
    if(!(branchId?startBranchSocial(game,actorId,best.goal,branchId,automatic)
      :shared?startSharedSocial(game,actorId,best.goal,shared.mode,shared.choiceId,automatic)
      :topic?startConversation(game,actorId,best.goal,topic)
      :startSocial(game,kind,actorId,best.goal,automatic)))return false;
    // Both residents are idle. Do not clear either existing action or path.
    paths[actorId]={points:best.points,index:0,id:'social:'+kind};
    if(pairPlan){
      game.socialAction[sofaPlan?'eveningSofa':'eveningStage']=pairPlan.stage;
      paths[partnerId]={points:pairPlan.partnerRoute,index:0,id:'social:'+kind};
      partner.event='Идёт на вечер вдвоём';
    }
    restartAutonomyWait();
    return true;
  };
  const socialWalkingFor=residentId=>{
    const session=game.socialAction;
    return session?.phase==='walking'&&
      (session.initiator===residentId||
        (session.shared?.mode==='leisure'&&
          Boolean((session.shared.tvPlan||session.shared.pairPlan)?.places?.[residentId]))||
        (session.branchAction?.id==='romance.evening'&&
          (session.eveningStage||session.eveningSofa)&&session.partner===residentId));
  };
  function legacyWalkRequested(id,action){
    const pair=game.additionalSocial;
    return (action?.phase==='walking'&&(action.id!=='hobby'||Boolean(readingRouteId(action))))||
      socialWalkingFor(id)||residentWorkPhase(game,id)==='departing'||
      (pair?.phase==='walking'&&(pair.initiator===id||pair.partner===id));
  }
  const impossibleQueuedHead=(residentId,task)=>{
    if(!task)return null;
    if(task.type==='object'&&task.autoTable!==true&&
      !resolveActionFurniture(game.world,task.actionId,task.targetInstanceId))
      return 'missing-target';
    if(task.type==='activity'){
      const activity=getActivityDefinition(HOBBY_ACTIVITIES,task.activityId);
      const kind=activity?.requiredCapabilities.includes('music.playback')?'music':
        activity?.requiredCapabilities.includes('art.paint')?'paint':'hobby';
      if(!resolveActionFurniture(game.world,kind,task.targetInstanceId))
        return 'missing-target';
      if(task.inventoryItemId&&!inventoryFor(game,residentId).some(x=>
        x.id===task.inventoryItemId&&x.type==='book'))return 'unavailable-gift';
    }
    if(task.type==='shared'&&task.mode==='gift'&&
      !inventoryFor(game,residentId).some(x=>x.id===task.choiceId))
      return 'unavailable-gift';
    if(task.type==='shared'&&task.mode==='leisure'&&
      ['music','books','tv'].includes(task.choiceId)&&
      task.targetInstanceId&&!resolveActionFurniture(game.world,
        task.choiceId==='books'?'hobby':task.choiceId,task.targetInstanceId))
      return 'missing-target';
    if(task.type==='grill'&&!grillApproach(game.world,task.instanceId))
      return 'missing-target';
    if(task.type==='outdoor'&&!outdoorBenchApproach(game.world,task.instanceId))
      return 'missing-target';
    if(task.type==='move'&&!isWalkable(task.x,task.z,game.world))
      return 'invalid-destination';
    return null;
  };
  dispatchPlannedActions=()=>{
    if(independentRuntime()||game.paused||dialogueNeedsDecision(game))return [];
    // Only proven-impossible commands move to a visible, saved review tray.
    // Busy furniture, another person's plan and temporary work never qualify.
    let parked=0;
    for(const id of HOUSEHOLD_IDS){
      const head=pendingActions(game.actionQueues,id)[0];
      const reason=impossibleQueuedHead(id,head);
      if(head&&reason&&parkQueuedHead(game.actionQueues,id,head.seq,reason,game.minutes)){
        routeRetryAt.delete(head.seq);routeFailures.delete(head.seq);parked++;
      }
    }
    if(parked){
      const message='Недоступные задания сохранены как отложенные в плане. Остальная очередь продолжит работу.';
      $('queue-feedback').textContent=message;
      renderQueuePanel(true);save(true);toast(message);
    }
    // An unfinished plan can mature before its watering command is reached.
    // Drop obsolete garden instructions without blocking subsequent FIFO tasks.
    let expired=0;
    for(const id of HOUSEHOLD_IDS)for(const task of [...pendingActions(game.actionQueues,id)]){
      if(task.type==='garden'&&!gardenRequestStillValid(game,id,task.instanceId,task.actionId))
        if(removeQueuedAction(game.actionQueues,id,task.seq))expired++;
      // Match-linked invitation never silently becomes a generic TV evening
      // after the actual fixture has ended; explicit FIFO intent expires.
      if(task.type==='shared'&&task.mode==='leisure'&&task.choiceId==='tv'&&
        task.sportsMatchId&&sportsWatchOpportunity(game)?.matchId!==task.sportsMatchId)
        if(removeQueuedAction(game.actionQueues,id,task.seq))expired++;
      if(task.type==='pool'&&Number.isFinite(task.queuedAt)&&
        game.minutes-task.queuedAt>=SWIM_MAX_WAIT_MINUTES)
        if(removeQueuedAction(game.actionQueues,id,task.seq))expired++;
    }
    if(expired){save(true);toast('Устаревшие действия удалены из очереди');}
    const refused=[];
    const started=dispatchActionQueues(game.actionQueues,{
      canStart(residentId,command){
        if(!HOUSEHOLD_IDS.includes(residentId)||game.socialAction||
           [game.additionalSocial?.initiator,game.additionalSocial?.partner].includes(residentId)||
           residentUnavailableForHome(game,residentId))return false;
        if(earlierReadyInvitation(game,residentId,command.seq))return false;
        if((routeRetryAt.get(command.seq)||0)>performance.now())return false;
        const actor=getActor(game,residentId);
        if(actor.action||sofaStates[residentId].progress>0||
          bedStates[residentId].progress>0||showerStates[residentId].active||
          toiletStates[residentId].active||fridgeLeaving[residentId])return false;
        if(command.type==='pool')return canBeginPoolSwim(game,residentId,command);
        if(command.type==='activity'){
          const activity=getActivityDefinition(HOBBY_ACTIVITIES,command.activityId);
          return (!command.inventoryItemId||inventoryFor(game,residentId).some(item=>
            item.type==='book'&&item.id===command.inventoryItemId))&&
            furnitureAvailable(game,
              activity?.requiredCapabilities.includes('music.playback')?'music':
              activity?.requiredCapabilities.includes('art.paint')?'paint':'hobby',
              residentId,command.targetInstanceId);
        }
        if(command.type==='object')
          return (command.actionId!=='cook'||canCookRecipe(game.kitchen,command.recipeId,
            currentSkillLevel(actor.skills,HOBBY_SKILLS,COOKING_SKILL_ID)))&&
            (command.autoTable===true&&command.actionId==='dining'
            ?Boolean(nearestAvailableDiningTable(game,residentId))
            :furnitureAvailable(game,command.actionId,residentId,command.targetInstanceId))&&
            !(command.actionId==='shower'&&HOUSEHOLD_IDS.some(id=>
              id!==residentId&&showerStates[id].active))&&
            !(command.actionId==='toilet'&&HOUSEHOLD_IDS.some(id=>
              id!==residentId&&toiletStates[id].active));
        if(command.type==='grill')return grillAvailable(game,residentId,command.instanceId)&&
          canGrillRecipe(game.kitchen,command.recipeId,
            currentSkillLevel(actor.skills,HOBBY_SKILLS,COOKING_SKILL_ID))&&
          Boolean(findPath(actor.position,grillApproach(game.world,command.instanceId),game.world));
        if(command.type==='garden')return gardenActionAllowed(game,residentId,
          command.instanceId,command.actionId,{ignoreReservation:true})&&
          Boolean(gardenApproach(game.world,command.instanceId,actor.position));
        if(command.type==='outdoor')return outdoorBenchAvailable(game,residentId,command.instanceId)&&
          Boolean(findPath(actor.position,outdoorBenchApproach(game.world,command.instanceId),game.world));
        if(command.type==='move'){
          if(!isWalkable(command.x,command.z,game.world))return false;
          let guard=legacyMoveHeadGuards.get(residentId);
          if(!guard){guard=newQueuedHeadGuard();legacyMoveHeadGuards.set(residentId,guard);}
          // Backoff has to occur BEFORE A*, not merely after failed start.
          if(guard.seq===command.seq&&game.minutes<guard.retryAt)return false;
          if(findPath(actor.position,{x:command.x,z:command.z},game.world)){
            legacyMoveHeadGuards.delete(residentId);
            return true;
          }
          if(inspectQueuedHead(guard,command.seq,'unreachable-route',
            game.minutes)==='park'&&
            parkQueuedHead(game.actionQueues,residentId,command.seq,
              'unreachable-route',game.minutes)){
            legacyMoveHeadGuards.delete(residentId);
            routeRetryAt.delete(command.seq);
            routeFailures.delete(command.seq);
            const notice=getActorName(residentId)+
              ': недостижимый маршрут сохранён в «Отложено». Остальной план продолжит работу.';
            $('queue-feedback').textContent=notice;
            renderQueuePanel(true);save(true);toast(notice);
          }
          return false;
        }
        const partnerId=command.targetId;
        // Current 3D scene is a two-person adapter; the queue core is N-person.
        if(!HOUSEHOLD_IDS.includes(partnerId)||partnerId===residentId||
          (residentId==='alex'?'mira':'alex')!==partnerId)return false;
        const partner=getActor(game,partnerId);
        if(residentUnavailableForHome(game,partnerId)||
           partner.action||sofaStates[partnerId].progress>0||
          bedStates[partnerId].progress>0||showerStates[partnerId].active||
          toiletStates[partnerId].active||fridgeLeaving[partnerId])return false;
        // Older personal plans of the invitee take priority over new invites.
        if((pendingActions(game.actionQueues,partnerId)[0]?.seq??Infinity)<
          command.seq)return false;
        if(!canStartSocial(game,command.type==='social'?command.actionId:'talk',
          residentId,false))return false;
        if(command.type==='branch'&&!availableSocialActions(
          game.socialGraph,residentId,partnerId,game.minutes)
          .some(a=>a.id===command.actionId&&a.enabled))return false;
        if(command.type==='shared'&&command.mode==='gift'&&
          !inventoryFor(game,residentId).some(item=>item.id===command.choiceId))
          return false;
        return true;
      },
      // No refusal when a task is blocked by another person or furniture.
      // This callback runs only for a startable HEAD, never on enqueue or on
      // an action already walking/using. Partner's consent stays separate.
      beforeStart(residentId,command){
        if(command.activityId===PAINT_ACTIVITY_ID&&game.artMarket){
          reconcileArtMarket(game);
          const q=artAdmissionQuote(game,residentId,command.paintMode,command.contentId);
          if(!q.ok||q.price!==command.paintExpectedPrice)return artReason(q.reason||'stale-quote');
        }
        const policy=moodActionPolicy(getActor(game,residentId),command);
        return policy.willing?null:policy.reason;
      },
      onRefused(residentId,command,reason){
        const resident=getActor(game,residentId);
        resident.event=reason;
        resident.autonomy.nextAt=Math.max(resident.autonomy.nextAt,game.minutes+12);
        refused.push({residentId,command,reason});
      },
      start(residentId,command){
        let started=false;
        if(command.type==='object'){
          const target=command.autoTable===true&&command.actionId==='dining'
            ?nearestAvailableDiningTable(game,residentId)?.instanceId
            :command.targetInstanceId;
          if(target||command.autoTable!==true)
            started=beginAction(command.actionId,false,residentId,true,target,
              null,null,null,command.recipeId||null,command.mirrorPractice===true,
              command.tvTalk===true,null,null,command.showerSinging===true);
        }
        else if(command.type==='activity'){
          const activity=getActivityDefinition(HOBBY_ACTIVITIES,command.activityId);
          const actionId=activity?.requiredCapabilities.includes('music.playback')?'music':
            activity?.requiredCapabilities.includes('art.paint')?'paint':'hobby';
          started=beginAction(actionId,false,residentId,true,command.targetInstanceId,
            command.activityId,command.contentId,command.inventoryItemId||null,null,false,false,
            command.paintMode??null,command.paintExpectedPrice??null);
        }
        else if(command.type==='outdoor')
          started=beginOutdoorBench(residentId,command.instanceId,true);
        else if(command.type==='grill')
          started=beginOutdoorGrill(residentId,command.instanceId,command.recipeId,true);
        else if(command.type==='garden')
          started=beginGardenAction(residentId,command.instanceId,command.actionId,true);
        else if(command.type==='pool'){
          const plan=beginPoolSwim(game,residentId,command);
          if(plan?.refused){started=true;toast(getActor(game,residentId).event);}
          else if(plan){
            paths[residentId]={id:'swim',points:plan.landPath,index:0};
            restartAutonomyWait(residentId);started=true;
          }
        }
        else if(command.type==='move'){
          const actor=getActor(game,residentId),goal={x:command.x,z:command.z};
          const route=findPath(actor.position,goal,game.world);
          if(route){
            actor.action={id:'move',phase:'walking',elapsed:0,automatic:false,goal};
            actor.event='Идёт в выбранное место';
            paths[residentId]={id:'move',points:route,index:0};
            restartAutonomyWait(residentId);started=true;
          }
        }
        else if(command.type==='social')
          started=beginSocial(command.actionId,false,residentId,null,null,null,true);
        else if(command.type==='conversation')
          started=beginSocial('talk',false,residentId,command.topicId,null,null,true);
        else if(command.type==='branch')
          started=beginSocial('talk',false,residentId,null,null,command.actionId,true);
        else if(command.type==='shared')
          started=beginSocial('talk',false,residentId,null,
            {mode:command.mode,choiceId:command.choiceId,
              targetInstanceId:command.targetInstanceId},null,true);
        if(started){
          routeRetryAt.delete(command.seq);
          routeFailures.delete(command.seq);
        }else{
          // Retain the player's task and retry later; NEVER busy-loop A*
          // on every fixed simulation step when a layout is unreachable.
          if(routeRetryAt.size>=24){routeRetryAt.clear();routeFailures.clear();}
          routeRetryAt.set(command.seq,performance.now()+900);
          const count=(routeFailures.get(command.seq)||0)+1;
          routeFailures.set(command.seq,count);
          if(count>=5&&parkQueuedHead(game.actionQueues,residentId,command.seq,
            'unreachable-route',game.minutes)){
            routeRetryAt.delete(command.seq);routeFailures.delete(command.seq);
            const notice=getActorName(residentId)+
              ': путь недоступен; задание сохранено в «Отложено». Остальной план может продолжаться.';
            $('queue-feedback').textContent=notice;
            renderQueuePanel(true);save(true);toast(notice);
          }
          if(count===3){
            const musicBlocked=command.type==='activity'&&[MUSIC_ACTIVITY_ID,MUSIC_DANCE_ACTIVITY_ID].includes(command.activityId);
            const message=getActorName(residentId)+
              (musicBlocked
                ? ': нет свободного подхода к музыкальному центру. В «Дом → Комната» поверни или перенеси его.'
                : ': путь пока недоступен — проверь расположение мебели или удали задание из очереди');
            $('queue-feedback').textContent=message;
            toast(message);
          }
        }
        return started;
      }
    });
    if(refused.length){
      // A self-refusal is not partner rejection: no socialGraph receipt,
      // memory, affection change or cancellation of a running task.
      const last=refused[refused.length-1];
      const message=getActorName(last.residentId)+': '+last.reason+
        ' — '+taskLabel(last.command).toLowerCase();
      $('queue-feedback').textContent=message;
      renderQueuePanel(true);
      toast(message); // small pointer-transparent corner notification (1.0o)
    }
    // Persist both actual starts and rejected HEAD removal atomically in v1,
    // so a reload cannot replay a self-refused command.
    if(started.length||refused.length)save(true);
    return started;
  };
  resetRuntime=()=>{
    reactionBadges.clear();clearSocialReactions(game);feedbackRoot=game;
    closeInsightPanel();socialFlashLeft=0;$('social-result').hidden=true;
    conversationTopicPicker=false;sharedPicker=false;branchPicker=false;
    socialMenuCategory=null;socialContextVisible=false;socialAnchor=null;queueVisible=false;
    conversationDisplayKey='';sharedDisplayKey='';branchDisplayKey='';
    socialMenuDisplayKey='';queueDisplayKey='';
    renderConversationPanel();renderSharedPanel();renderBranchPanel();
    renderSocialMenu();renderQueuePanel();
    for(const id of HOUSEHOLD_IDS){paths[id]={points:null,index:0,id:null};resetWalkGuard(legacyCareGuards[id]);}
    legacyCareOverflow.clear();
    socialWalkGuard=newSocialWalkGuard();lastRescueOverflowSeq=null;
    benchVisualTargets.alex=null;benchVisualTargets.mira=null;
    for(const id of HOUSEHOLD_IDS)dryWalk[id].reset(residentRenderPoint(game,id));
    facing=0;gait=0;miraFacing=0;miraGait=0;fridgeOpen=0;
    for(const id of HOUSEHOLD_IDS){fridgeLeaving[id]=false;fridgeWasUsing[id]=false;}
    for(const id of HOUSEHOLD_IDS){
      sofaStates[id]=initialLegacySofaState(id);
      diningVisual[id]=null;
      sofaVisualTargets[id]=null;
      romanticSofaSlots[id]=null;
      bedStates[id]=createBedTransition();
      showerStates[id]=createShowerTransition();
      toiletStates[id]=createToiletTransition();
      animationStates[id]=createAnimationState();
      applyShowerAppearance(id==='alex'?alexRig:miraRig,false,false);
    }
    meshyAlex.reset();
    meshyMira.reset();
    if(!independentRuntime()){
      game.position=nearestWalkable(game.position,game.world);
      game.otherSim.position=nearestWalkable(game.otherSim.position,game.world);
    }
    alexSeatInstanceId=null;
    drawnDiningChairs.clear(); // reset returns every visual-only chair to its saved position
    updateDecorNodes();poolVisual.sync(game.world?.outdoors);renderOutdoorGround();renderOutdoorFeatures();
    Object.assign(display,legacyRigPose('alex'));
    Object.assign(miraDisplay,legacyRigPose('mira'));
    showerPrivacy.enabled=false;
    toiletPrivacy.enabled=false;
    for(const drop of showerDrops)drop.enabled=false;
  };
  avatar.setPosition(display.x,display.y,display.z);
  miraAvatar.setPosition(miraDisplay.x,miraDisplay.y,miraDisplay.z);
  avatar.enabled=legacyScenePresence.alex&&!residentAwayAtWork(game,'alex');
  miraAvatar.enabled=legacyScenePresence.mira&&!residentAwayAtWork(game,'mira');

  // Lighting and orbital camera.
  const sun = new pc.Entity('Sun'); sun.addComponent('light',{
    type:'directional', intensity:1.4, color:new pc.Color(1,0.94,0.84), castShadows:false
  }); sun.setEulerAngles(50,-40,0); app.root.addChild(sun);
  const fill = new pc.Entity('Fill'); fill.addComponent('light',{
    type:'directional', intensity:0.6, color:new pc.Color(0.76,0.87,1), castShadows:false
  }); fill.setEulerAngles(15,160,0); app.root.addChild(fill);
  const camera = new pc.Entity('Camera');
  camera.addComponent('camera',{ clearColor:new pc.Color(0.85,0.91,0.86), fov:41, nearClip:.1, farClip:180 });
  app.root.addChild(camera);
  // GFX-05 owns only this world camera. Studio/portrait cameras keep their
  // existing color settings; legacy lighting also preserves its original output.
  const colorMode=new URLSearchParams(location.search).get('color');
  const worldColorProfile=createWorldColorProfile({pc,camera:camera.camera,
    enabled:enhancedWorldLighting&&colorMode!=='legacy'});
  if(colorMode==='qa')window.__LifeSimWorldColor=worldColorProfile.status;
  // GFX-02: the existing Sun is the sole world shadow source, with one
  // bounded map. Fill/lamps stay shadow-free; CAS owns its separate layer.
  const dayNightRenderer=createDayNightRenderer({scene:app.scene,sun,fill,camera,Color:pc.Color,
    profile:enhancedWorldLighting?'enhanced':'legacy',shadowType:experimentalWorldShadows?pc.SHADOW_PCF5_32F:null});
  const worldShadowBudget=experimentalWorldShadows&&Number.isInteger(pc.LAYERID_WORLD)
    ?createWorldShadowBudget(pc.LAYERID_WORLD):null;
  // Refresh only while the world sun casts shadows. No full traversal on
  // every frame, and no mutations during the separate borrowed CAS scene.
  if(worldShadowBudget){
    let lastBudget=-Infinity,wasActive=false;
    app.on('prerender',()=>{
      const active=!studioSuspended&&dayNightRenderer.lightingStatus().shadowEnabled;
      if(!active){wasActive=false;return;}
      const now=performance.now();
      if(wasActive&&now-lastBudget<250)return;
      wasActive=true;lastBudget=now;
      worldShadowBudget.apply([...app.root.findComponents('render'),...app.root.findComponents('model')]);
    });
  }
  if(worldLightingMode==='qa')
    window.__LifeSimWorldLighting=()=>({...dayNightRenderer.lightingStatus(),budget:worldShadowBudget?.status()??null});
  currentOutdoorDaylight=dayNightRenderer.update(game.calendar,game.minutes);
  worldColorProfile.update(currentOutdoorDaylight.normalizedDaylight);
  syncOutdoorLights(currentOutdoorDaylight);
  setCameraBuildBounds(CAMERA_LOT_BOUNDS);
  const view={...CAMERA_INITIAL};
  const selectedCityPlace=()=>getActor(game,activeHudResident())?.place;
  function fenceWorld03VisualFault(message){
    if(world03VisualFault)return;
    world03VisualFault=true;
    // The durable native outcome remains authoritative. Stop writers and
    // input in this document, rather than reverting a confirmed handoff.
    retireOwnerReadForReload();
    independentStorageSession?.retire?.();
    retireSaveLease();
    neighborhoodScene?.dispose();
    const dialog=document.createElement('dialog');
    dialog.id='world03-visual-recovery';dialog.className='city-recovery-dialog';
    dialog.setAttribute('aria-label','Восстановление 3D-сцены');
    const title=document.createElement('h2');title.textContent='Не удалось показать участок';
    const detail=document.createElement('p');detail.textContent=message;
    const retry=document.createElement('button');retry.type='button';retry.id='world03-visual-reload';
    retry.className='startup-retry';retry.textContent='Перезагрузить игру';
    retry.addEventListener('click',()=>window.location.reload());
    dialog.append(title,detail,retry);document.body.append(dialog);
    dialog.addEventListener('cancel',e=>e.preventDefault());
    dialog.showModal();retry.focus({preventScroll:true});
  }
  function syncCityScene(place){
    if(!neighborhoodScene||!place)return false;
    if(neighborhoodScene.status().key===neighborhoodSceneKey(place,legacyOwnerTopology.mapping.lotId))return true;
    const prepared=neighborhoodScene.prepare(place);
    return prepared.ok&&neighborhoodScene.activate(prepared.token,place);
  }
  function applyCityCameraBounds(){
    if(!neighborhoodScene)return;
    const b=neighborhoodScene.projection.bounds;
    setCameraBuildBounds({minX:b.minX,maxX:b.maxX,minZ:b.minZ,maxZ:b.maxZ,minDistance:CAMERA_LOT_BOUNDS.minDistance,maxDistance:120});
  }
  if(spatialContext(game)){
    neighborhoodScene=createNeighborhoodScene({pc,app,topology:legacyOwnerTopology});
    if(!requireDurableTravelHandoffs(game)||!syncCityScene(selectedCityPlace()))throw Error('world03-scene-startup');
    applyCityCameraBounds();
    if(!residentAtHome(game,activeHudResident())){
      const point=residentRenderPoint(game,activeHudResident());
      if(point){view.centerX=point.x;view.centerZ=point.z;cityFollow=true;}
    }
    app.once('destroy',()=>{neighborhoodMap?.dispose();neighborhoodScene?.dispose();});
  }
  // GFX-04: bounded floor contacts; legacy query or real shadow map disables them.
  const contactMode=new URLSearchParams(location.search).get('contact');
  const contactShadows=createWorldContactShadows({pc,app,enabled:contactMode!=='legacy'&&enhancedWorldLighting&&!experimentalWorldShadows,
    surfaceAt:(x,z)=>lotSurfaceAt(game.world,x,z)});
  if(contactMode==='qa')window.__LifeSimContactShadows=contactShadows.status;
  if(contactShadows.status().enabled){
    app.on('prerender',()=>{
      if(studioSuspended||document.hidden||buildMode||furnishMode||outdoorMode||view.distance>30){
        contactShadows.update([],true);return;
      }
      const rows=residentIdsForSimulation(game).map(id=>{
        const actor=getActor(game,id),legacy=id==='alex'||id==='mira';
        const node=legacy?(id==='alex'?avatar:miraAvatar):casFigures.get(id);
        const care=legacy?(sofaStates[id]?.progress>0||bedStates[id]?.progress>0||
          showerStates[id]?.active||toiletStates[id]?.active):casCareFrames.has(id);
        return {id,visible:!!actor&&!!node?.enabled&&!residentAwayAtWork(game,id),
          blocked:!!care||!!physicalPairFrame(game,id)||!!addressedTvVisualAction(id)||sleepZzzVisible(actor),
          action:actor?.action?.id??null,position:node?.getPosition()};
      });
      contactShadows.update(rows);
    });
  }
  const cameraTarget=new pc.Vec3(view.centerX,view.centerY,view.centerZ);
  function cameraUpdate(){
    const y=view.yaw*Math.PI/180,p=view.pitch*Math.PI/180;
    cameraTarget.set(view.centerX,view.centerY,view.centerZ);
    camera.setPosition(view.centerX+Math.sin(y)*Math.cos(p)*view.distance,
      view.centerY+Math.sin(p)*view.distance,
      view.centerZ+Math.cos(y)*Math.cos(p)*view.distance);
    camera.lookAt(cameraTarget);
    dayNightRenderer.setViewDistance(view.distance);
  }
  function setView(next){Object.assign(view,next);cameraUpdate();}
  let cameraFocus=null;
  cancelSelectedCameraFocus=()=>{cameraFocus=null;};
  focusSelectedCamera=(id,{reveal=false}={})=>{
    if(!residentIdsForSimulation(game).includes(id)||buildMode||furnishMode||outdoorMode||
      dialogueNeedsDecision(game)||document.querySelector('.app-shell').dataset.parcel)return false;
    if(residentAwayAtWork(game,id)){
      toast((residentDisplayName(game,id)||'Житель')+' сейчас на работе — камера осталась на участке');
      return false;
    }
    const point=residentRenderPoint(game,id);
    if(neighborhoodScene)cityFollow=true;
    if(!Number.isFinite(point?.x)||!Number.isFinite(point?.z))return false;
    cameraFocus={id,remaining:1.35,revealDistance:reveal?Math.max(12,Math.min(view.distance,CAMERA_INITIAL.distance)):null};
    return true;
  };
  cameraUpdate();
  $('reset-camera-btn').addEventListener('click',()=>{
    cameraFocus=null;setView(CAMERA_INITIAL);
    // Camera reset must not teleport a pending shop object.
    toast('Камера сброшена');
  });
  const performIndependentResidence=command=>{
    if(!mobR4QA||!canWriteGameSave()||buildMode||furnishMode||outdoorMode||dialogueNeedsDecision(game)||careerPhone.interviewNeedsDecision()||shiftSummary.isOpen()||document.querySelector('.app-shell').dataset.parcel)
      return {ok:false,reason:'storage-or-modal-locked'};
    const admission=qualifyNativePopulationIntent(game,legacyOwnerTopology,command);
    if(!admission.ok)return admission;
    const result=independentStorageSession.residence(command);
    if(!result.ok){verifyIndependentStorage();return result;}
    retireOwnerReadForReload();window.location.reload();return {ok:true,id:result.id};
  };
  // Only actual, visible and non-private CAS rigs may be captured. The
  // isolated camera uses their existing mesh instances, not the stand-ins.
  function portraitEligible(id){
    if(document.hidden||restoreReloadPending||buildMode||furnishMode||outdoorMode||casCreation?.isOpen()||dialogueNeedsDecision(game)||residentAwayAtWork(game,id))return false;
    const actor=getActor(game,id),actual=a5World?.headPosition(id);
    return !!actor&&actor.action?.id!=='swim'&&!casCareFrames.has(id)&&!sleepZzzVisible(actor)&&!!casFigures.get(id)?.enabled&&!!actual?.visible&&!!actual.position;
  }
  async function captureWorldPortrait(id,{explicit=false}={}){
    if(studioSuspended)return null;
    const actor=getActor(game,id),node=casFigures.get(id),actual=a5World?.headPosition(id),yaw=a5World?.facingYaw(id);
    if(!actor||residentAwayAtWork(game,id)||casCareFrames.has(id)||sleepZzzVisible(actor)||actor.action?.id==='swim'||!node?.enabled||!actual?.visible||!actual.position||!Number.isFinite(yaw)||(!explicit&&!portraitEligible(id)))return null;
    const row=a5World.stats().find(r=>r.id===id);
    if(row?.status!=='ready'||row.bones!==104||!row.visible||row.fallback)return null;
    const source=await captureCasPortraitCanvas({pc,app,subject:node,head:actual.position,yaw,document,onDiagnostic:(stage,error)=>{if(mobDiagnostic)console.warn('CAS_PORTRAIT_WORLD',id,stage,error??'');}});
     const result=captureRegistryCanvas(document,source);
     if(source&&!result&&mobDiagnostic)console.warn('CAS_PORTRAIT_WORLD',id,'rejected-jpeg');
     return result;
  }
  const activePortraits=createActivePortraitHydrator({
    cache:sharedRegistryPortraitCache(window),
    keyFor:id=>residentCasSceneIds(game).includes(id)?registryPortraitKey(id,residentVisualOwner(game,id)):null,
    eligible:portraitEligible,capture:id=>captureWorldPortrait(id),retryMs:2000,
    onReady:()=>{if(r91Hud)updateCareerHud();}
  });
  if(studioEnabled){
    studioHost=createNativeStudioHost({pc,app,canvas,worldCamera:camera,document,
      mayOpen:()=>Boolean(casCreation?.isOpen())&&canWriteGameSave()&&!buildMode&&!furnishMode&&!outdoorMode&&!restoreReloadPending,
      readRuntime:()=>a5World,
      setSuspended:value=>{studioSuspended=value;cameraGesture.clear();residentDoubleTap.clear();if(value){musicAudio.update(null);sleepPerf.discontinuity();sleepPerfFrame=null;}else if(!graphicsRestartRequired)viewportHealth.resume(performance.now());},
      recover:()=>{if(graphicsRestartRequired)return graphicsSettings.recoverWithoutWrite();if(!save(true))return false;retireGraphicsDocument();location.reload();return true},
      reloadWithoutWrite:()=>{if(graphicsRestartRequired){graphicsSettings.recoverWithoutWrite();return;}retireGraphicsDocument();location.reload();},
      readWorld:()=>({root:JSON.stringify(game),minutes:game.minutes,paused:game.paused,selected:activeHudResident()})});
    if(studioQA){
      let worldFrames=0,worldUpdates=0;
      app.on('postrender',()=>{if(!studioSuspended)worldFrames++});
      app.on('update',()=>{if(!studioSuspended)worldUpdates++});
      window.__CASStudioQA=Object.freeze({state:studioHost.state,joints:studioHost.joints,trace:studioHost.trace,counts:()=>({worldFrames,worldUpdates})});
    }
  }
  if(casCreationEnabled(location.search)){
    const trigger=document.createElement('button');
    trigger.id='menu-cas-create-btn';trigger.type='button';trigger.textContent=mobR4QA||!legacyDiagnostic?'Персонажи':'Семья · Персонажи';
    if(r91Candidate&&$('r91-profile-entry')?.before)$('r91-profile-entry').before(trigger);else $('menu-find-resident-btn').after(trigger);
    // Keep the existing renderer and autosave path if a legacy save has an
    // unsupported live intent. Opening the registry is the explicit point
    // at which a safe preflight may activate it; never auto-cancel actions.
    let activationPending=false,openLegacyOnce=false;
    trigger.addEventListener('click',event=>{
      if(mobR4QA||legacyDiagnostic)return;
      if(openLegacyOnce){openLegacyOnce=false;return;}
      if(!canWriteGameSave()||buildMode||furnishMode||outdoorMode||dialogueNeedsDecision(game)||careerPhone.interviewNeedsDecision()||shiftSummary.isOpen()||document.querySelector('.app-shell').dataset.parcel)return;
      event.stopImmediatePropagation();
      if(activationPending)return;
      activationPending=true;
      const fallback=reason=>{
        activationPending=false;
        if(v1WriteUncertain||boundWriteUncertain){toast('Реестр недоступен: перезагрузите игру перед продолжением');return;}
        openLegacyOnce=true;
        toast(reason==='quota'?'Недостаточно места для реестра. Прежняя игра сохранена.':'Реестр пока недоступен для этого сохранения. Открыта прежняя библиотека. Заверши текущие действия и попробуй снова.');
        trigger.click();
      };
      // Activation already owns the common production grant; never reacquire it.
      if(!canWriteGameSave()){fallback('lock-unavailable');return;}
      try{
          if(localStorage.getItem(registryReleaseKey)!==null){retireOwnerReadForReload();location.reload();return;}
          // Validate the actual live state BEFORE replacing even a legacy
          // autosave. The existing normal save boundary writes only the
          // checked v1 state, and the original stays as the lineage.
          const candidate=JSON.stringify(game);
          const prepared=prepareIndependentCheckpointMigration(candidate);
          if(!prepared.ok){fallback(prepared.reason);return;}
          if(!save(true)){fallback('storage-failed');return;}
          const opened=openIndependentStorageSession(saveStorage,SAVE_KEY,registryReleaseKey,{allowPortableBackup:true,lease:citySaveLease,catalog:legacyOwnerTopology.catalog,mapping:legacyOwnerTopology.mapping});
          if(opened.status!=='ready'){fallback(opened.reason);return;}
          const result=opened.write();
          if(!result.ok){if(opened.uncertain)fenceUncertainBoundWrite();fallback(result.reason);return;}
          retireOwnerReadForReload();location.reload();
      }catch{fallback('storage-failed');}
    },true);
    casCreation=mountCharacterCreation({
      document,trigger,returnFocus:$('view-toggle'),r91Registry:r91Candidate,
      onStudioCreate:studioHost?async callbacks=>{
        if(!callbacks.isLive())return false;
        await ensureA5World();
        return callbacks.isLive()&&studioHost.open('female',callbacks);
      }:null,
      onStudioPreview:studioQA&&studioHost?()=>{if(!studioHost.open(new URLSearchParams(location.search).get('studio-sex')==='male'?'male':'female'))toast('3D-студия пока недоступна. Дождитесь загрузки жителей.');}:null,
      onSelectResident:r91Candidate?id=>chooseHudResident(id,{focus:false}):null,
      registryPortraitFallback:r91Candidate?id=>r91Hud?.originalPortrait(id):null,
      directory:()=>characterDirectory(game),
      population:mobR4QA?()=>createPopulationDirectory(game):null,
      readProfile:mobR4QA?id=>readPopulationProfile(game,id):null,
      portraitOwner:mobR4QA?id=>residentVisualOwner(game,id)??(game.characterLibrary?.profilesById?.[id]?.appearance?{kind:'cas',appearance:game.characterLibrary.profilesById[id].appearance}:null):null,
      captureActivePortrait:mobR4QA?async id=>{
        if(studioSuspended||graphicsRestartRequired)return null;
        if(!HOUSEHOLD_IDS.includes(id))return captureWorldPortrait(id,{explicit:true});
        if(!activeResidentActor(game,id)||residentAwayAtWork(game,id)||casCareFrames.get(id)?.private)return null;
        const legacy=id==='alex'||id==='mira',node=legacy?(id==='alex'?avatar:miraAvatar):casFigures.get(id);
        if(!node?.enabled)return null;
        const legacyHead=legacy?(id==='alex'?meshyAlex:meshyMira).moodHead:null;
        const actual=legacy?null:a5World?.headPosition(id);
        if(!legacy&&!actual?.visible||legacy&&!legacyHead)return null;
        const pos=legacy?legacyHead.getPosition():actual.position;
        if(!pos||![pos.x,pos.y,pos.z].every(Number.isFinite))return null;
        const front=node.getRotation().transformVector(new pc.Vec3(0,0,1));
        const yaw=legacy?Math.atan2(front.x,front.z)*180/Math.PI:a5World?.facingYaw(id);
        if(!Number.isFinite(yaw))return null;
        if(app.graphicsDevice.isWebGPU){
          const portrait=await captureCasPortraitCanvas({pc,app,subject:node,head:pos,yaw,document});
          if(graphicsRestartRequired||!canWriteGameSave())return null;
          return captureRegistryCanvas(document,portrait);
        }
        const old={...view};
        try{setView({centerX:pos.x,centerY:pos.y-.12,centerZ:pos.z,yaw,pitch:6,distance:1.55});
          app.render();return captureRegistryCanvas(document,canvas);
        }catch{return null;}finally{setView(old);if(!graphicsRestartRequired)try{app.render()}catch{}}
      }:null,
      onResidence:mobR4QA?performIndependentResidence:null,
      onDeleteFormer:mobR4QA?id=>{
        if(!canWriteGameSave()||buildMode||furnishMode||outdoorMode||dialogueNeedsDecision(game)||careerPhone.interviewNeedsDecision()||shiftSummary.isOpen()||document.querySelector('.app-shell').dataset.parcel)return {ok:false,reason:'storage-or-modal-locked'};
        const result=independentStorageSession.profile({type:'delete-former',id,confirmed:true});
        if(!result.ok){verifyIndependentStorage();return result;}
        retireOwnerReadForReload();window.location.reload();return {ok:true,id:result.id};
      }:null,
      mayOpen:()=>canWriteGameSave()&&!buildMode&&!furnishMode&&!outdoorMode&&
        !dialogueNeedsDecision(game)&&!careerPhone.interviewNeedsDecision()&&!shiftSummary.isOpen()&&
        !document.querySelector('.app-shell').dataset.parcel,
      beforeOpen:()=>{setViewOpen(false);residentDoubleTap.clear();cameraFocus=null;if(mobR4QA)save(true);},
      canAdmit:()=>canWriteGameSave()&&residentIdsForSimulation(game).length<4,
      onDelete:id=>{
        if(!canWriteGameSave())return {ok:false,reason:'storage-failed'};
        if(mobR4QA){const result=independentStorageSession.profile({type:'delete-draft',id,confirmed:true});if(result.ok)replaceOwnerReadRoot(result.root);else verifyIndependentStorage();return result;}
        const proposal=proposeCharacterDeletion(game,id,loadHousehold);
        const result=commitCharacterCreation(game,proposal,bytes=>canWriteGameSave()&&writeGameCandidate(JSON.parse(bytes)).ok);
        if(result.ok)replaceOwnerReadLibrary(result.root.characterLibrary);
        return result;
      },
      onAdmit:id=>{
        if(!canWriteGameSave())return {ok:false,reason:'storage-failed'};
        const admission=qualifyNativePopulationIntent(game,legacyOwnerTopology,{type:'admit',id});
        if(!admission.ok)return admission;
        if(mobR4QA){const result=independentStorageSession.profile({type:'admit',id});if(result.ok){retireOwnerReadForReload();window.location.reload();}else verifyIndependentStorage();return result;}
        const proposal=proposeResidentAdmission(game,id);
        const result=commitResidentAdmission(game,proposal,bytes=>canWriteGameSave()&&writeGameCandidate(JSON.parse(bytes)).ok);
        if(result.ok){retireOwnerReadForReload();window.location.reload()}
        return result;
      },
      onCreate:draft=>{
        if(!canWriteGameSave())return {ok:false,reason:'storage-failed',writeState:'blocked'};
        try{
          if(mobR4QA){
            const result=independentStorageSession.profile({type:'create',draft});
            if(result.ok){replaceOwnerReadRoot(result.root);return result;}
            verifyIndependentStorage();
            // The canonical bound session distinguishes ambiguity from a stale or
            // unavailable preflight. Keep its exact outcome, not a second writer.
            return {...result,writeState:boundWriteUncertain||independentStorageSession.uncertain||result.reason==='uncertain-write'?'uncertain':!canWriteGameSave()?'blocked':'rejected'};
          }
          const proposal=proposeCharacterCreation(game,draft,loadHousehold);
          let writeResult=null;
          const result=commitCharacterCreation(game,proposal,bytes=>{
            if(!canWriteGameSave()){writeResult={ok:false,reason:'storage-locked'};return false;}
            writeResult=writeGameCandidate(JSON.parse(bytes));return writeResult.ok;
          });
          if(!result.ok)return {...result,reason:writeResult?.reason??result.reason,
            writeState:v1WriteUncertain?'uncertain':!canWriteGameSave()?'blocked':writeResult?.ok?'uncertain':'rejected'};
          // The live household reference and every active subsystem remain unchanged.
          replaceOwnerReadLibrary(result.root.characterLibrary);
          return {ok:true,id:proposal.id};
        }catch(e){
          // An exception crossing the writer boundary may be post-commit.
          // Revoke authority rather than allowing a second candidate write.
          if(mobR4QA)fenceUncertainBoundWrite();else fenceUncertainV1Write();
          return {ok:false,reason:'storage-failed',writeState:'uncertain'};
        }
      }
    });
  }
  if(mobDiagnostic)window.__LifeSimMOBR4QA=Object.freeze({
    status:()=>({ready:canWriteGameSave(),locked:saveStorageLocked,initial:independentStorageSession?.initial??null,
      residents:residentIdsForSimulation(game),selected:activeHudResident(),directory:createPopulationDirectory(game).list(),
      scene:residentSceneOccupants(game),minutes:game.minutes,paused:game.paused,
      legacyVisuals:{alex:avatar.enabled,mira:miraAvatar.enabled}}),
    portraits:()=>activePortraits.status(),
    save:()=>save(true),
    residence:performIndependentResidence
  });
  $('menu-find-resident-btn').addEventListener('click',()=>{
    if(dialogueNeedsDecision(game)||buildMode||furnishMode||outdoorMode||
      document.querySelector('.app-shell').dataset.parcel)return;
    cameraFocus=null;
    residentDoubleTap.clear();
    setViewOpen(false);
    focusSelectedCamera(activeHudResident(),{reveal:true});
  });
  $('menu-lot-camera-btn').addEventListener('click',()=>{
    if(furnishMode||buildMode||outdoorMode||dialogueNeedsDecision(game)||
      document.querySelector('.app-shell').dataset.parcel)return;
    cameraFocus=null;
    residentDoubleTap.clear();
    setView({...view,centerX:7,centerZ:0,distance:44,pitch:61});
    setViewOpen(false);toast('Весь участок: коснись земли, чтобы отправить жителя');
  });
  // One finger pans by default; two fingers orbit and pinch.
  // Side button temporarily switches one-finger movement to rotation.
  let oneFingerMode='pan';
  const rotateButton=$('rotate-camera-btn');
  const showCameraMode=()=>{
    const rotating=oneFingerMode==='orbit';
    rotateButton.setAttribute('aria-pressed',String(rotating));
    rotateButton.setAttribute('aria-label',rotating
      ?'Выключить вращение камеры одним пальцем'
      :'Включить вращение камеры одним пальцем');
    rotateButton.title=rotating?'Вернуть перемещение одним пальцем'
      :'Вращать одним пальцем';
    rotateButton.querySelector('small').textContent=rotating?'ВРАЩЕНИЕ':'ПОВОРОТ';
    $('hint').textContent=rotating
      ?'Земля → выбор «Идти сюда» · один палец — вращение · два — масштаб'
      :'Земля → выбор «Идти сюда» · свайп — камера · два — масштаб';
  };
  rotateButton.addEventListener('click',()=>{
    oneFingerMode=oneFingerMode==='orbit'?'pan':'orbit';
    showCameraMode();
    if(furnishMode&&shopPlacing)renderMarket();
    toast(oneFingerMode==='orbit'
      ?'Поворот включён: вращай одним пальцем'
      :'Перемещай одним пальцем · вращай двумя');
  });
  showCameraMode();

  // Pure session separates a deliberate tap from any rotation/pan/pinch.
  // A second pointer disqualifies the whole touch until BOTH are released.
  const cameraGesture=createCameraGestureSession();
  activeViewportPointers=()=>cameraGesture.count();
  if(neighborhoodScene){
    const canOpenCity=()=>canWriteGameSave()&&!studioSuspended&&!world03VisualFault&&!buildMode&&!furnishMode&&!outdoorMode&&!dialogueNeedsDecision(game)&&!careerPhone.interviewNeedsDecision()&&!shiftSummary.isOpen()&&!casCreation?.isOpen();
    executeWorld03Travel=command=>{
      if(!canOpenCity()||queueEditWriting||careerApplicationWriting)return {ok:false,reason:'storage-locked'};
      queueEditWriting=true;
      try{
        const result=independentStorageSession.travelCommand(game,command);
        if(!result.ok)verifyIndependentStorage();
        else if(command.type==='enqueue'){cityFollow=true;renderQueuePanel(true);}
        return result;
      }finally{queueEditWriting=false;}
    };
    neighborhoodMap=createNeighborhoodMapUI({document,topology:legacyOwnerTopology,getRoot:()=>game,getSelected:activeHudResident,canOpen:canOpenCity,
      onPause:paused=>{world03MapPause=paused;cameraGesture.clear();renderPauseButton();},
      onTravel:request=>executeWorld03Travel({type:'enqueue',request}),
      onClose:()=>{}});
    openWorld03Map=lotId=>{
      if(!canOpenCity())return false;
      closeGroundWalkMenu();select(null);setViewOpen(false);setHomeOpen(false);
      const opened=neighborhoodMap.open($('view-toggle'));
      if(opened&&lotId)neighborhoodMap.select(lotId);
      return opened;
    };
    $('menu-world03-map').hidden=false;
    $('menu-world03-home').hidden=false;
    $('menu-world03-place').hidden=false;
    $('menu-world03-map').addEventListener('click',()=>openWorld03Map());
    $('menu-world03-home').addEventListener('click',()=>openWorld03Map(legacyOwnerTopology.mapping.lotId));
    $('menu-world03-stop').addEventListener('click',()=>{
      const id=activeHudResident(),a=getActor(game,id),q=game.actionQueues?.byResident?.[id]??[];
      const travelId=a?.action?.id==='travel'?a.action.travelId:q.find(x=>x.type==='travel')?.travelId;
      if(travelId){const result=executeWorld03Travel({type:'cancel',travelId});if(result.ok){toast('Маршрут остановлен');renderQueuePanel(true);}}
      setViewOpen(false);
    });
    $('menu-world03-park').addEventListener('click',()=>{
      const id=activeHudResident(),head=game.actionQueues?.byResident?.[id]?.[0];
      if(head&&head.type!=='travel'&&!residentAtHome(game,id)){
        const result=executeWorld03Travel({type:'park-home-head',residentId:id,seq:head.seq});
        if(result.ok){toast('Домашнее действие отложено');renderQueuePanel(true);}
      }
      setViewOpen(false);
    });
    if(world03QA)window.__LifeSimWorld03QA=Object.freeze({
      observe:()=>({ready:bootReadyToSave,minutes:game.minutes,manualPause:game.paused,mapPause:world03MapPause,
        visualFault:world03VisualFault,locked:saveStorageLocked,selected:activeHudResident(),scene:neighborhoodScene.status(),
        residents:activeResidentEntries(game).map(([id,a])=>({id,place:JSON.parse(JSON.stringify(a.place)),position:{...a.position},
          city:residentRenderPoint(game,id),action:a.action?.id??null,event:a.event,needs:{...a.needs}})),
        camera:{...view}})
    });
  }
  function cityDestinationAt(pos){
    if(!neighborhoodScene)return null;
    const {near,far}=furnitureRay(pos),dy=far.y-near.y,t=-near.y/dy;
    if(!Number.isFinite(t)||t<0||t>1)return null;
    const point={x:near.x+(far.x-near.x)*t,z:near.z+(far.z-near.z)*t};
    for(const lot of neighborhoodScene.projection.lots){
      const p=cityToLocal(legacyOwnerTopology.catalog,lot.id,point);
      if(p.ok&&p.point.x>=lot.bounds.minX&&p.point.x<=lot.bounds.maxX&&p.point.z>=lot.bounds.minZ&&p.point.z<=lot.bounds.maxZ)return lot.id;
    }
    return null;
  }
  // Persist expiration before allowing the next FIFO command to start.
  // A denied write keeps the pending entry and pauses the simulation, so
  // a quota problem cannot turn into one storage attempt per frame.
  const partnerWaitHost={
    transition:id=>HOUSEHOLD_IDS.includes(id)&&!independentRuntime()&&(
      sofaStates[id].progress>0||bedStates[id].progress>0||showerStates[id].active||
      toiletStates[id].active||fridgeLeaving[id]),
    expire(id,task){
      if(pendingActions(game.actionQueues,id)[0]!==task)return false;
      const result=commitQueueCommand({type:'remove-pending',residentId:id,seq:task.seq});
      if(!result.ok){
        if(independentRuntime())setIndependentHouseholdControls(game,{paused:true});
        else game.paused=true;
        renderPauseButton();
      }
      const message=result.ok
        ?'Совместное действие отменено · '+residentDisplayName(game,task.targetId)+' пока не может присоединиться'
        :'Не удалось сохранить отмену. Действие осталось в плане. Игра на паузе.';
      $('queue-feedback').textContent=message;
      renderQueuePanel(true);toast(message,{record:false});
      return result.ok;
    }
  };
  function advanceWorld03Quantum(receipts){
    // Native sweep advances the clock/needs once. A cross-frame step remains
    // at its physical endpoint until the scene is staged and native save read
    // back. The root and actor objects retain their canonical identities.
    const events=advanceHouseholdRuntime(game,.30,receipts,captureNativeEffectOwner(game,legacyOwnerTopology),partnerWaitHost);
    if(events===null)return null;
    if(!neighborhoodScene||performance.now()<cityRetryAt)return events??[];
    for(const [id,actor] of activeResidentEntries(game)){
      if(actor.action?.id!=='travel'||actor.event!=='Ожидает подтверждения перехода')continue;
      const proposal=prepareNativeTravelHandoff(game,id);
      if(!proposal.ok)continue;
      // Only the controlled resident changes the currently visible scene;
      // other residents still receive an exact guarded physical handoff.
      const displayPlace=id===activeHudResident()?proposal.place:selectedCityPlace();
      const stage=neighborhoodScene.prepare(displayPlace);
      if(!stage.ok){
        if(neighborhoodScene.status().disposed){fenceWorld03VisualFault('Сцена недоступна. Последнее подтверждённое сохранение не изменено.');return null;}
        cityRetryAt=performance.now()+1500;toast('Не удалось подготовить участок');break;
      }
      const committed=independentStorageSession.commitTravelHandoff(game,proposal.token);
      if(!committed.ok){
        const canceled=neighborhoodScene.cancel(stage.token);
        verifyIndependentStorage();
        if(saveStorageLocked||boundWriteUncertain)return null;
        if(!canceled){fenceWorld03VisualFault('Не удалось освободить сцену. Перезагрузи игру.');return null;}
        cityRetryAt=performance.now()+1500;toast('Переход не подтверждён: '+committed.reason);break;
      }
      if(!neighborhoodScene.activate(stage.token,displayPlace)){
        fenceWorld03VisualFault('Переход сохранён. Перезагрузи игру для восстановления 3D.');return null;
      }
    }
    return events;
  }
  // User may view the entire lot from the same camera in touch Build mode.
  const gesturePoint=e=>({id:e.pointerId,x:e.clientX,y:e.clientY});
  // F1 edit mode: UI state is ephemeral; only confirmed domain transactions
  // change the optional v1 world.furniture save extension. No action is consumed.
  let editSession=null,editSelectedId=null,editDrag=null;
  let furnitureLotEdit=null,buildLotEdit=null,outdoorLotEdit=null;
  const lotEditCurrent=token=>matchesNativeLotEdit(token,game,legacyOwnerTopology);
  // Native editors produce these detached previews inside this private game
  // closure. A public city session never admits a caller-built replacement.
  writeLiveEditorCandidate=next=>{
    const reject=reason=>({ok:false,reason});
    if(!canWriteGameSave()||independentStorageSession?.format!=='city'||
      independentStorageSession.root!==game||
      ![furnitureLotEdit,buildLotEdit,outdoorLotEdit,parcel?.lotEdit].some(lotEditCurrent))
      return reject('stale-editor-owner');
    const fields=['world','shop','financialHistory'],keys=Object.keys(game);
    if(!next||typeof next!=='object'||Array.isArray(next)||Object.keys(next).length!==keys.length||
      keys.some(key=>!Object.hasOwn(next,key)||!fields.includes(key)&&next[key]!==game[key])||
      fields.some(key=>Object.getOwnPropertyDescriptor(next,key)?.writable!==true))
      return reject('invalid-editor-candidate');
    const before={world:game.world,shop:game.shop,financialHistory:game.financialHistory};
    const restore=()=>{for(const key of fields)game[key]=before[key];};
    let confirmed=false;
    try{
      for(const key of fields)game[key]=next[key];
      const saved=independentStorageSession.write(game);
      if(!saved.ok){restore();return saved;}
      confirmed=true;
      // The native handler subsequently adopts its own returned preview.
      // Give it the exact durable finance annotations, never the older copy.
      next.financialHistory=game.financialHistory;
      return saved;
    }catch{
      if(!confirmed)restore();
      fenceUncertainBoundWrite();
      return {ok:false,reason:'uncertain-write',writeState:'uncertain',recoveryRequired:true};
    }
  };
  let buildSession=null,buildDrag=null,buildTool='camera',pendingBuild=null,buildPreviousView=null,selectedBuildWall=null;
  let selectedBuildRoom=null,selectedBuildRoomInfo=null,buildRoomRotation=0;
  let finishFloor='floor.oak',finishWall='wall.sage',finishCeiling='ceiling.chalk',
    finishFacade='facade.brick',finishSide='both';
  let porchMaterial='porch.stone',porchDepth=3;
  const openingChoice={door:'door.simple',window:'window.classic',arch:'arch.round'};
  let selectedBuildOpening=null,selectedBuildRoof=null;
  const roofChoice={styleId:'roof.gable',materialId:'roof.slate',pitch:.38,eaves:.4};
  let shopOpen=false,warehouseOpen=false,shopSelected=null,shopPose=null;
  // UX-02b is transient: the canonical root-v1 world and wallet are not
  // touched until the player confirms a valid owned-item placement.
  let ownedPlacement=null,ownedSwipeRawPose=null;
  let shopSelectedItemId=null; // stable SKU, independently from prefabId
  let shopManualPose=false,shopPreviousCameraMode=null;
  let shopPlacing=false,shopPreviewEntity=null,shopPreviewType=null;
  let shopSwipeRawPose=null; // transient, unsnapped, never stored
  let lastShopCameraPreviewAt=0;
  let windowPreviewWallMode=null;
  const syncWindowPlacementWalls=()=>{
    const active=!!(shopPlacing&&isWindowPanel(shopSelectedItemId)||ownedPlacement&&isWindowPanel(game.world.furniture.instances.find(i=>i.instanceId===ownedPlacement.instanceId)?.itemDefinitionId));
    if(active&&windowPreviewWallMode===null){windowPreviewWallMode=constructionWallMode;constructionWallMode='up';syncConstructionRender(true);updateDecorNodes();}
    else if(!active&&windowPreviewWallMode!==null){constructionWallMode=windowPreviewWallMode;windowPreviewWallMode=null;syncConstructionRender(true);updateDecorNodes();}
  };
  const ghostValid=mat('#3b9c73',{opacity:.23});
  const ghostInvalid=mat('#b84d55',{opacity:.26});
  const furnitureGhost=box('F1 placement preview',0,.075,0,.1,.038,.1,ghostValid);
  furnitureGhost.enabled=false;
  const marketGhost=box('F2 shop preview',0,.078,0,.1,.04,.1,ghostValid);
  marketGhost.enabled=false;
  const lockedFurnitureIds=(includePending=true)=>{
    const busy=new Set();
    for(const c of casCareFrames.values())if(c.targetId)busy.add(c.targetId);
    if(game.additionalSocial?.physicalPlan?.bedId)busy.add(game.additionalSocial.physicalPlan.bedId);
    if(game.socialAction?.eveningStage?.instanceId)
      busy.add(game.socialAction.eveningStage.instanceId);
    if(game.socialAction?.eveningSofa?.instanceId)
      busy.add(game.socialAction.eveningSofa.instanceId);
    // Unaddressed shared plans in old saves: do not remove the partner's seat.
    if(game.socialAction?.shared&&!game.socialAction.shared.tvPlan)
      for(const item of game.world.furniture.instances)
        if(['sofa','tv','bed'].includes(item.prefabId)&&item.location==='home')
          busy.add(item.instanceId);
    const lockPrefab=prefabId=>{
      // Conservative transient lock over all instances of this prefab:
      // future F2 can add duplicates without original home-*-1 hardcodes.
      for(const item of game.world.furniture.instances)
        if(item.prefabId===prefabId&&item.location==='home')busy.add(item.instanceId);
    };
    // A finished need action may still have a physical stand-up, dressing,
    // masking or fridge-door-close animation. F1b forbids relocating those
    // assemblies until all residents are visually clear of the fixture.
    for(const id of HOUSEHOLD_IDS){
      if(bedStates[id].progress>0){
        if(bedVisualTargets[id])busy.add(bedVisualTargets[id]);
        else lockPrefab('bed'); // legacy transition: fail closed
      }
    }
    for(const id of HOUSEHOLD_IDS){
      if(sofaStates[id].progress>0){
        if(sofaVisualTargets[id])busy.add(sofaVisualTargets[id]);
        else lockPrefab('sofa'); // legacy transition before target migration
      }
    }
    if(Object.values(showerStates).some(s=>s.active))
      lockPrefab('shower');
    if(Object.values(toiletStates).some(s=>s.active))
      lockPrefab('toilet');
    if(fridgeOpen>.001||Object.values(fridgeLeaving).some(Boolean))
      lockPrefab('fridge');
    const addressedPlan=game.additionalSocial?.pairPlan;
    if(addressedPlan){busy.add(addressedPlan.instanceId);for(const p of Object.values(addressedPlan.places))if(p.seatId)busy.add(p.seatId);}
    const jointTv=game.socialAction?.shared?.tvPlan;
    if(jointTv){
      busy.add(jointTv.tvId);
      for(const id of HOUSEHOLD_IDS){
        const seat=jointTv.places?.[id]?.seatId;
        if(seat)busy.add(seat);
      }
    }
    for(const id of residentIdsForSimulation(game)){
      const actor=getActor(game,id);
      if(actor?.action?.targetInstanceId)busy.add(actor.action.targetInstanceId);
      else if(actor?.action?.id){
        const prefab=Object.values(FURNITURE_CATALOG).find(def=>
          def.actionId===actor.action.id)?.prefabId;
        if(prefab)lockPrefab(prefab);
      }
      if(actor?.action?.id==='hobby'&&actor.action.readingSeatInstanceId)
        busy.add(actor.action.readingSeatInstanceId);
      if(actor?.action?.id==='tv'&&actor.action.watchSeatInstanceId)
        busy.add(actor.action.watchSeatInstanceId);
      if(actor?.action?.id==='cook'&&actor.action.prepInstanceId)
      busy.add(actor.action.prepInstanceId);
    if(actor?.action?.id==='dining'&&actor.action.diningSeatInstanceId)
        busy.add(actor.action.diningSeatInstanceId);
      // Pending commands identify the same durable instance ID after moving
      // or rotating it, so allow repositioning to repair a blocked approach.
      // Storing/selling is still prohibited while commands are pending.
      if(includePending)for(const pending of pendingActions(game.actionQueues,id)){
        if(['object','activity'].includes(pending.type)&&pending.targetInstanceId)
          busy.add(pending.targetInstanceId);
        else if(pending.type==='object'){
          const prefab=Object.values(FURNITURE_CATALOG).find(def=>
            def.actionId===pending.actionId)?.prefabId;
          if(prefab)lockPrefab(prefab);
        }
      }
    }
    return [...busy];
  };
  const editorContext=(allowQueuedReposition=false)=>({
    lockedInstanceIds:lockedFurnitureIds(!allowQueuedReposition),
    construction:game.world.construction,
    outdoors:game.world.outdoors,
    readySupportInstanceIds:[...decorNodes].filter(([,node])=>node.enabled&&meshyFurniture.hasModel(node)).map(([id])=>id),
    ceilingY:BUILD_WALL_HEIGHTS[game.world.construction?.wallHeightClass||'normal'].value,
    residents:residentSceneOccupants(game).map(({x,z})=>({x,z}))
  });
  const editorLabel=instanceId=>{
    const item=game.world.furniture.instances.find(i=>i.instanceId===instanceId);
    return item?(furnitureProduct(item.itemDefinitionId)?.name||
      FURNITURE_CATALOG[item.prefabId].name):'Предмет';
  };
  const editorMessage=(reason)=>{
    const messages={
      'fixed-or-missing':'Встроенную кухню пока нельзя перемещать: она связана со стеной',
      reserved:'Предмет занят или уже указан в очереди действий',
      'room-bounds':'Слишком близко к стене или за пределами комнаты',
      wall:'Предмет пересекает стену',
      'blocked-opening':'Оставь проход свободным',
      collision:'Здесь уже стоит другая мебель',
      'resident-blocked':'Здесь стоит житель — перемести предмет в другое место',
      'pool-landing-blocked':'Предмет перекроет вход или выход из бассейна',
      'pool-exit-unreachable':'После перестановки путь к бассейну станет недоступен',
      'pool-water-overlap':'В этом месте уже построен бассейн',
      'unreachable-bed':'После переноса к кровати нельзя подойти',
      'unreachable-fridge':'После переноса нельзя добраться до холодильника',
      'unreachable-shower':'После переноса нельзя добраться до душа',
      'unreachable-toilet':'После переноса нельзя добраться до туалета',
      'unreachable-sofa':'После переноса нельзя добраться до дивана',
      'invalid-pose':'Это положение невозможно', 'unchanged':'Положение не изменилось',
      'empty-history':'Больше нечего отменять или повторять',
      'not-in-shop':'Этот товар пока недоступен',
      'protected-item':'Этот предмет встроен в конструкцию и пока не отделяется',
      'last-essential':'Нельзя убрать последнюю необходимую мебель · сначала установи замену',
      'missing-working-replacement':'Замена есть, но к ней нельзя безопасно подойти',
      'missing-appraisal':'Для этого предмета ещё не определена оценочная стоимость',
      'unreachable-sofa':'К этому дивану нельзя пройти · выбери другое место',
      'unreachable-tv':'Нельзя подойти к экрану этого телевизора · выбери другое место',
      'unreachable-music':'К музыкальному центру не подойти · поверни его или освободи проход',
      'unreachable-seat':'К предмету нельзя подойти · освободи место спереди',
      'unreachable-kitchen':'Оставь место для подхода к кухонной мебели',
      'kitchen-floor-support':'Перед кухонным предметом нужен пол на одном уровне · поверни или передвинь его',
      'unreachable-utility':'К этой мебели нельзя подойти · освободи место перед ней',
      'insufficient-credits':'Недостаточно пробных кредитов',
      'full-household':'Слишком много предметов',
      'missing-window-mount':'Подведи окно к свободной непрерывной стене',
      'window-mount-occupied':'На этом участке стены уже есть окно или декор',
      'window-mount-blocks-construction':'Сначала перенеси окно или убери его на склад',
      'missing-light-mount':'Нужна настоящая стена рядом или пол внутри комнаты',
      'light-mount-occupied':'На этом креплении уже есть светильник',
      'mounted-light-blocks-construction':'Сначала перенеси или убери светильник с изменяемой стены',
      'already-stored':'Предмет уже на складе',
      'not-stored':'Предмет не на складе',
      'duplicate-id':'Конфликт идентификатора покупки',
      'wallet-limit':'Переполнение кошелька'
      ,'invalid-support-graph':'Опора изменилась · выбери поверхность снова'
      ,'support-fit-or-clearance':'Предмет не помещается или мешает взаимодействию'
      ,'support-not-ready':'Дождись загрузки опорного предмета'
      ,'support-cycle':'Предмет нельзя поставить на себя или на свою композицию'
      ,'support-ceiling':'Композиция не помещается по высоте'
      ,'save-failed':'Не удалось сохранить · расстановка и деньги не изменены'
    };
    return messages[reason]||'Не удалось разместить мебель безопасно';
  };
  const editorFeedback=(message,invalid=false)=>{
    const element=$('furnish-feedback');
    element.textContent=message;
    element.dataset.invalid=String(invalid);
  };
  const editorItem=id=>game.world.furniture.instances.find(i=>i.instanceId===id);
  const ownedQuote=()=>ownedPlacement?quoteOwnedPlacement(
    game.world.furniture,game.shop,ownedPlacement.kind,
    ownedPlacement.instanceId,ownedPlacement.pose,editorContext()):null;
  const renderOwnedPlacement=()=>{
    syncWindowPlacementWalls();
    const stage=ownedPlacement,box=$('furnish-owned-preview');
    box.hidden=!stage;
    $('furniture-editor').dataset.ownedPlacing=String(!!stage);
    if(!stage)return;
    const item=editorItem(stage.instanceId);
    if(!item)return;
    const quote=ownedQuote();
    const changed=stage.kind==='restore'||item.x!==stage.pose.x||
      item.z!==stage.pose.z||item.yaw!==stage.pose.yaw||JSON.stringify(item.support??null)!==JSON.stringify(stage.pose.support??null);
    const canConfirm=!!quote?.ok&&changed;
    $('furnish-owned-name').textContent=(stage.kind==='restore'?'Со склада · ':'Перестановка · ')+
      editorLabel(stage.instanceId);
    $('furnish-owned-status').textContent=!changed?'Передвинь предмет или поверни его':
      quote?.ok?'✓ Подходит · '+(stage.kind==='restore'?'возврат бесплатный':'бесплатная перестановка'):
      '✕ '+editorMessage(quote?.reason);
    $('furnish-owned-status').dataset.invalid=String(changed&&!quote?.ok);
    $('furnish-owned-confirm').disabled=!canConfirm;
    $('furnish-owned-confirm').textContent=stage.kind==='restore'
      ?'✓ Вернуть бесплатно':'✓ Подтвердить';
    $('furnish-owned-turn').disabled=isWindowPanel(item.itemDefinitionId);
    const installed=quote?.ok&&isWindowPanel(item.itemDefinitionId)?quote.world.instances.find(i=>i.instanceId===item.instanceId):null;
    const rect=instanceRect(installed||stage.pose,FURNITURE_CATALOG[item.prefabId].footprint);
    const frame=furnitureSupportModel.preview(game.world.furniture,stage.instanceId,stage.pose);
    furnitureGhost.setPosition((rect.minX+rect.maxX)/2,(frame.ok?frame.poses.get(stage.instanceId).y:0)+.075,(rect.minZ+rect.maxZ)/2);
    furnitureGhost.setLocalScale(Math.max(.15,rect.maxX-rect.minX),.038,
      Math.max(.15,rect.maxZ-rect.minZ));
    furnitureGhost.render.material=canConfirm?ghostValid:ghostInvalid;
    furnitureGhost.enabled=furnishMode;
    updateDecorNodes(stage.instanceId,stage.pose);
    $('hint').textContent=oneFingerMode==='orbit'
      ?'Коснись пола для выбора места · два пальца — камера'
      :'Перемещай предмет пальцем · два пальца — камера';
  };
  const cancelOwnedPlacement=(feedback=true)=>{
    if(!ownedPlacement)return;
    ownedPlacement=null;ownedSwipeRawPose=null;
    syncWindowPlacementWalls();
    editDrag=null;canvas.dataset.furnitureGrab='false';
    furnitureGhost.enabled=false;
    updateDecorNodes();renderFurnitureSelection();renderWarehouse();
    if(feedback)editorFeedback('Отменено · мебель, склад и кошелёк без изменений');
  };
  const beginOwnedPlacement=(kind,id)=>{
    if(!furnishMode||shopOpen||ownedPlacement)return false;
    const item=editorItem(id);
    if(!item||(kind==='move'?!canMoveFurniture(item):
      kind!=='restore'||item.location!=='storage'))return false;
    const initial=kind==='restore'
      ?findOwnedPlacement(game.world.furniture,game.shop,kind,id,editorContext())
      :{x:item.x,z:item.z,yaw:item.yaw,...(item.support?{support:{...item.support}}:{})};
    ownedPlacement={kind,instanceId:id,pose:initial||
      {x:item.x,z:item.z,yaw:item.yaw}};
    ownedSwipeRawPose=null;
    if(kind==='move')editSelectedId=id;
    renderFurnitureSelection();
    editorFeedback(kind==='restore'
      ?'Примерка со склада · бесплатно. Выбери место и подтверди.':
      'Перестановка · положение сохранится только после подтверждения.');
    return true;
  };
  const showGhost=(instanceId,pose=null,valid=true)=>{
    const item=editorItem(instanceId);
    if(!item||!canMoveFurniture(item)){furnitureGhost.enabled=false;return;}
    const chosen=pose||item;
    const rect=instanceRect(chosen,FURNITURE_CATALOG[item.prefabId].footprint);
    furnitureGhost.setPosition((rect.minX+rect.maxX)/2,.075,
      (rect.minZ+rect.maxZ)/2);
    furnitureGhost.setLocalScale(Math.max(.1,rect.maxX-rect.minX),.038,
      Math.max(.1,rect.maxZ-rect.minZ));
    furnitureGhost.render.material=valid?ghostValid:ghostInvalid;
    furnitureGhost.enabled=furnishMode;
  };
  const lightControl=document.createElement('label');
  lightControl.textContent='Режим света ';
  lightControl.className='furnish-light-control';
  const lightModeSelect=document.createElement('select');
  lightModeSelect.id='furnish-light-mode';
  lightModeSelect.setAttribute('aria-label','Режим настенного или потолочного светильника');
  for(const [value,label] of [['auto','Авто'],['on','Вкл'],['off','Выкл']]){
    const option=document.createElement('option');option.value=value;option.textContent=label;
    lightModeSelect.append(option);
  }
  lightControl.append(lightModeSelect);
  $('furnish-commands').append(lightControl);
  lightModeSelect.addEventListener('change',()=>{
    if(!furnishMode||!editSession)return;
    if(!currentFurnitureEconomy()){editorFeedback('Баланс или участок изменились. Открой редактор заново.',true);return;}
    const item=game.world.furniture.instances.find(x=>x.instanceId===editSelectedId);
    if(!item||!MOUNTED_LIGHTS[item.itemDefinitionId])return;
    const changed=setMountedLightMode(game.world.furniture,item.instanceId,lightModeSelect.value);
    if(!changed.ok)return;
    const done=editSession.transactMarket({...changed,shop:game.shop,
      instanceId:item.instanceId,amount:0});
    if(!done.ok)return;
    game.world.furniture=done.world;game.shop=done.shop;
    updateDecorNodes();renderFurnitureSelection();save(true);
    editorFeedback('Режим света сохранён');
  });
  const renderFurnitureSelection=()=>{
    const item=editorItem(editSelectedId);
    const selectable=!!item&&item.location==='home';
    lightControl.hidden=!selectable||!MOUNTED_LIGHTS[item?.itemDefinitionId];
    if(!lightControl.hidden)lightModeSelect.value=item.lightMode||'auto';
    $('furnish-commands').hidden=!furnishMode||shopOpen||warehouseOpen||!selectable||!!ownedPlacement;
    // Unlike the former hidden selection-only turn button, this room toolbar
    // is always present. A native picker lets Safari users select items even
    // when the 3D ray is partly covered by another piece of furniture.
    const roomTools=$('furnish-room-tools');
    roomTools.hidden=!furnishMode||shopOpen||warehouseOpen||!!ownedPlacement;
    if(!roomTools.hidden){
      const picker=$('furnish-item-select');
      const prompt=document.createElement('option');
      prompt.value='';prompt.textContent='Выбери мебель…';
      const options=[prompt];
      for(const instance of game.world.furniture.instances){
        if(!canMoveFurniture(instance))continue;
        const option=document.createElement('option');
        option.value=instance.instanceId;
        option.textContent=editorLabel(instance.instanceId)+
          (instance.instanceId.startsWith('shop-')?' · №'+instance.instanceId.split('-').at(-1):'');
        options.push(option);
      }
      picker.replaceChildren(...options);
      picker.value=selectable&&canMoveFurniture(item)?item.instanceId:'';
    }
    $('furnish-rotate').disabled=!selectable||!canMoveFurniture(item);
    $('furnish-move').disabled=!selectable||!canMoveFurniture(item);
    const tradable=selectable&&canTradeMarketInstance(item);
    const storeQuote=tradable?storeMarketItem(game.world.furniture,game.shop,
      item.instanceId,editorContext()):null;
    const saleQuote=tradable?sellMarketItem(game.world.furniture,game.shop,
      item.instanceId,editorContext()):null;
    $('furnish-store').disabled=!storeQuote?.ok;
    $('furnish-restore').hidden=true; // storage gets its own visible item actions
    $('furnish-sell').disabled=!saleQuote?.ok;
    $('furnish-sell').textContent=saleQuote?.ok
      ?'Продать · +'+saleQuote.amount+' кр.':'Продать';
    $('furnish-selected-card').textContent=selectable
      ?editorLabel(item.instanceId)+' · '+(item.instanceId.startsWith('shop-')
        ?'Куплено':'Исходная мебель')+' · В комнате':'Выбери предмет в комнате';
    $('furnish-trade-status').textContent=!selectable?'':[
      'Склад: '+(storeQuote?.ok?'бесплатно':editorMessage(storeQuote?.reason||'protected-item')),
      'Продажа: '+(saleQuote?.ok?'+'+saleQuote.amount+' кр.':
        editorMessage(saleQuote?.reason||'protected-item'))
    ].join(' · ');
    // M15: a last bed is protected with guidance, not an obscure tooltip.
    const lastBed=selectable&&item.prefabId==='bed'&&
      (storeQuote?.reason==='last-essential'||saleQuote?.reason==='last-essential');
    if(lastBed)$('furnish-trade-status').textContent=
      'Одна кровать в доме. Чтобы убрать или продать её, сначала поставь другую.';
    $('furnish-protected-shop').hidden=!lastBed;
    $('furnish-store').title=storeQuote?.ok?'Поместить на склад бесплатно':
      editorMessage(storeQuote?.reason||'protected-item');
    $('furnish-sell').title=saleQuote?.ok?'Продажа с подтверждением':
      editorMessage(saleQuote?.reason||'protected-item');
    const history=editSession?.state();
    $('furnish-undo').disabled=!furnishMode||!history?.canUndo;
    $('furnish-redo').disabled=!furnishMode||!history?.canRedo;
    $('furnish-title').textContent=shopPlacing?'Выбираем место':shopOpen?'Магазин':
      warehouseOpen?'Склад':item&&selectable
        ?'Обстановка · '+editorLabel(item.instanceId):'Обстановка';
    if(shopOpen||warehouseOpen||!selectable)furnitureGhost.enabled=false;
    else if(!ownedPlacement)showGhost(editSelectedId);
    $('furnish-balance').textContent='Кредиты: '+game.shop.credits;
    renderOwnedPlacement();
  };
  const chooseFurniture=id=>{
    const item=editorItem(id);
    editSelectedId=item?.location==='home'?item.instanceId:null;
    renderFurnitureSelection();
    if(item?.location==='storage')
      editorFeedback('Этот предмет на складе. Открой вкладку «Склад».');
    else if(item&&!canMoveFurniture(item))
      editorFeedback(editorMessage('fixed-or-missing'),true);
    else if(item)
      editorFeedback(editorLabel(id)+': нажми «Переставить» или удерживай палец 0,5 секунды');
    else editorFeedback('Коснись предмета на 3D-сцене или открой каталог');
  };
  // F4b2: store UI selects SKU identity; renderer/footprint still use prefab.
  const shopListings=selectShopCatalog();
  const shopQualityRegistry=legacyObjectRegistry();
  // Sculptural SVG previews reuse modelKey geometry; no image downloads and
  // no PlayCanvas instances are created while scrolling the store.
  const svgNS='http://www.w3.org/2000/svg';
  const buildProductThumbnail=offer=>{
    const meshSku=meshyFurnitureDisplaySku(offer.itemId);
    if(meshSku&&furnitureVisualMode!=='legacy'){
      // Real GLB snapshots generated by the protected public CI pipeline.
      // The 32 unsupported SKUs keep authored procedural sketches.
      const photo=document.createElement('img');
      photo.className='furnish-sku-sketch furnish-meshy-thumb';
      photo.src=meshyFurnitureThumbnailUrl(meshSku);
      photo.alt='';photo.decoding='async';photo.loading='lazy';
      photo.addEventListener('error',()=>{
        const svg=buildProductThumbnail({...offer,itemId:'__procedural__'});
        photo.replaceWith(svg);
      },{once:true});
      return photo;
    }
    const svg=document.createElementNS(svgNS,'svg');
    svg.setAttribute('viewBox','0 0 92 76');
    svg.setAttribute('aria-hidden','true');
    svg.classList.add('furnish-sku-sketch');
    const recipe=furnitureThumbnailFaces(offer.prefabId,offer.modelKey);
    for(const face of recipe){
      const part=document.createElementNS(svgNS,face.kind==='ellipse'?'ellipse':'polygon');
      part.setAttribute('fill',face.fill);
      if(face.kind==='ellipse'){
        for(const attribute of ['x','y','rx','ry'])
          part.setAttribute(attribute==='x'?'cx':attribute==='y'?'cy':attribute,String(face[attribute]));
      }else{
        part.setAttribute('points',face.points.map(p=>p.join(',')).join(' '));
      }
      svg.append(part);
    }
    return svg;
  };
  let shopRoomCategory=null,shopFunctionCategory=null;
  let shopTypeCategory=null,shopSearchText='';
  // Separate visual staging entity is never a purchased item and never enters
  // world.furniture or household saves. The floor outline shows validation.
  const clearShopPreviewEntity=()=>{
    if(shopPreviewEntity){shopPreviewEntity.destroy();shopPreviewEntity=null;}
    shopPreviewType=null;
    marketGhost.enabled=false;
  };
  const syncShopPreviewEntity=()=>{
    if(!shopOpen||!shopPlacing||!shopSelected){
      clearShopPreviewEntity();return;
    }
    const requestedPreviewType=shopSelected+'|'+(shopSelectedItemId||'');
    if(shopPreviewType!==requestedPreviewType){
      clearShopPreviewEntity();
      const template=decorTemplates.get(shopSelected);
      if(template){
        shopPreviewEntity=template.clone();
        shopPreviewEntity.name='Unsaved furniture placement preview';
        if(shopSelectedItemId)applySkuModel(shopPreviewEntity,shopSelectedItemId);
        app.root.addChild(shopPreviewEntity);
        meshyFurniture.attach(shopPreviewEntity,
          meshyFurnitureDisplaySku(shopSelectedItemId)||shopSelectedItemId);
        shopPreviewType=requestedPreviewType;
      }
    }
    if(shopPreviewEntity){
      if(isWindowPanel(shopSelectedItemId)){
        const q=quoteWindowMount(game.world.construction,game.world.furniture,shopSelectedItemId,shopPose);
        shopPreviewEntity.enabled=q.ok;
        if(q.ok){shopPreviewEntity.setPosition(q.pose.x,q.pose.y,q.pose.z);shopPreviewEntity.setEulerAngles(0,-q.pose.yaw,0);}
        return;
      }
      shopPreviewEntity.enabled=!!shopPose;
      if(shopPose){
        const previewId='preview-prop-1',child={instanceId:previewId,prefabId:shopSelected,itemDefinitionId:shopSelectedItemId,location:'home',x:shopPose.x,z:shopPose.z,yaw:shopPose.yaw};
        const frame=furnitureSupportModel.preview({...game.world.furniture,instances:[...game.world.furniture.instances,child]},previewId,shopPose);
        shopPreviewEntity.setPosition(shopPose.x,frame.ok?frame.poses.get(previewId).y:0,shopPose.z);
        shopPreviewEntity.setEulerAngles(0,-shopPose.yaw,0);
      }
    }
  };
  const renderMarket=()=>{
    syncWindowPlacementWalls();
    // In buy-to-place the one-finger gesture moves the object, not the camera.
    if(furnishMode&&shopPlacing)
      $('hint').textContent=oneFingerMode==='orbit'
        ?'Один палец — вращение камеры · два — вращение и масштаб'
        :'Один палец — перемещение предмета · два — камера и масштаб';
    else showCameraMode();
    $('furnish-shop').hidden=!shopOpen;
    $('furnish-warehouse').hidden=!warehouseOpen;
    $('furnish-shop-toggle').setAttribute('aria-expanded',String(shopOpen));
    $('furnish-warehouse-toggle').setAttribute('aria-expanded',String(warehouseOpen));
    $('furnish-edit-toggle').setAttribute('aria-pressed',String(!shopOpen&&!warehouseOpen));
    $('furnish-shop').dataset.placing=String(shopPlacing);
    $('furniture-editor').dataset.shopPlacing=String(shopPlacing);
    $('furnish-placement-guide').hidden=!shopPlacing;
    $('furnish-place-cancel').hidden=!shopPlacing;
    $('furnish-placement-controls').hidden=!shopPlacing;
    marketGhost.enabled=false;
    if(!shopOpen){clearShopPreviewEntity();return;}
    for(const button of $('furnish-stock').querySelectorAll('button')){
      const active=button.dataset.itemId===shopSelectedItemId;
      button.setAttribute('aria-pressed',String(active));
      button.classList.toggle('selected-product',active);
      button.querySelector('.furnish-selected-mark').hidden=!active;
    }
    const listing=shopListings.find(i=>i.itemId===shopSelectedItemId);
    const visibleShopListings=selectShopCatalog({
      roomCategoryId:shopRoomCategory,functionCategoryId:shopFunctionCategory,
      typeCategoryId:shopTypeCategory,searchText:shopSearchText
    });
    const comparable=listing&&!shopPlacing
      ?compareShopVariants(shopQualityRegistry,visibleShopListings,listing.itemId):[];
    const comparePanel=$('furnish-variant-compare');
    comparePanel.hidden=!shopOpen||shopPlacing||comparable.length===0;
    // Data is produced by the canonical SKU registry, never from 3D/UI state.
    const compareRows=$('furnish-variant-rows');
    compareRows.replaceChildren();
    if(!comparePanel.hidden)for(const other of comparable){
      const line=document.createElement('div');
      line.className='furnish-variant-row';
      const description=document.createElement('p');
      description.textContent=formatShopVariantComparison(other);
      const selectVariant=document.createElement('button');
      selectVariant.type='button';
      selectVariant.className='furnish-variant-select';
      selectVariant.textContent='Выбрать вариант';
      selectVariant.setAttribute('aria-label','Выбрать в каталоге: '+other.name);
      selectVariant.addEventListener('click',()=>{
        // Recheck the CURRENT catalog filters and placement status.
        // A stale comparison row can never select a hidden SKU or buy it.
        if(!furnishMode||!shopOpen||shopPlacing)return;
        const currentVisible=selectShopCatalog({
          roomCategoryId:shopRoomCategory,functionCategoryId:shopFunctionCategory,
      typeCategoryId:shopTypeCategory,searchText:shopSearchText
        });
        const id=chooseComparableVariant(shopQualityRegistry,currentVisible,
          shopSelectedItemId,other.itemId);
        if(!id)return;
        chooseShopProduct(id);
        if(game.shop.credits>=shopListings.find(item=>item.itemId===id).price)
          $('furnish-buy').click();
        else editorFeedback('Недостаточно кредитов для выбранной модели',true);
        $('furnish-buy').focus({preventScroll:true});
      });
      line.append(description,selectVariant);compareRows.append(line);
    }
    $('furnish-placement-guide').hidden=!shopPlacing;
    $('furnish-placing-name').textContent=listing?.name||'Предмет';
    $('furnish-placing-status').textContent=shopPlacing
      ?(isWindowPanel(listing?.itemId)?'Подведи окно к стене: поворот и крепление автоматические.':MOUNTED_LIGHTS[listing?.itemId]?.mount==='wall'
        ?'Проведи по полу вдоль стены: бра крепится к ближайшему свободному сегменту.'
        :MOUNTED_LIGHTS[listing?.itemId]?.mount==='ceiling'
          ?'Коснись пола нужной комнаты — светильник поднимется к потолку.'
          :'Веди предмет пальцем по полу. Два пальца — камера.'):'';
    const preview=shopPlacing&&listing&&shopPose
      ?buyMarketItem(game.world.furniture,game.shop,shopSelectedItemId,shopPose,editorContext())
      :null;
    const suitable=preview?.ok===true;
    const previewLabel=!listing?'Выбери товар в каталоге':
      !shopPlacing?'Выбран: '+listing.name+' · '+listing.effectText+'. Коснись карточки для примерки или нажми «Примерить».':
      !shopPose?'Место не выбрано. Коснись пола или нажми «Найти место»':
      suitable?'✓ Место подходит · веди предмет пальцем, «Установить» для покупки':
      '✕ '+editorMessage(preview.reason)+' · подбери другое место свайпом';
    $('furnish-preview').textContent=previewLabel;
    $('furnish-preview').dataset.invalid=String(shopPlacing&&!!listing&&!suitable);
    const purchaseSummary=$('furnish-action-summary');
    if(purchaseSummary)purchaseSummary.textContent=shopPlacing
      ?'Примерка · '+(listing?.name||'предмет')+' · деньги не списаны'
      :listing?'Выбран: '+listing.name+' · '+listing.price+' кр.':'Выбери мебель для примерки';
    $('furnish-buy').textContent=shopPlacing?'✓ Купить и установить · '+(listing?.price??0)+' кр.':
      'Примерить · '+(listing?.price??0)+' кр.';
    // Browsing/trying a SKU is free, even when the family cannot afford it.
    // Only the final purchase requires the authoritative wallet/placement quote.
    $('furnish-buy').disabled=shopPlacing?!suitable:!listing;
    $('furnish-preview-turn').disabled=!shopPlacing||!shopPose||isWindowPanel(shopSelectedItemId);
    syncShopPreviewEntity();
    if(shopPlacing&&shopPose&&listing){
      const installed=preview?.ok&&isWindowPanel(shopSelectedItemId)?preview.world.instances.find(i=>i.instanceId===preview.instanceId):null;
      const rect=instanceRect(installed||shopPose,FURNITURE_CATALOG[shopSelected].footprint);
      marketGhost.setPosition((rect.minX+rect.maxX)/2,.079,(rect.minZ+rect.maxZ)/2);
      marketGhost.setLocalScale(Math.max(.22,rect.maxX-rect.minX+.14),.052,
        Math.max(.22,rect.maxZ-rect.minZ+.14));
      marketGhost.render.material=suitable?ghostValid:ghostInvalid;
      marketGhost.enabled=furnishMode;
    }
  };
  const renderWarehouse=()=>{
    const stored=game.world.furniture.instances.filter(item=>
      item.location==='storage'&&canTradeMarketInstance(item));
    $('furnish-storage-count').textContent=String(stored.length);
    $('furnish-storage-empty').hidden=stored.length>0;
    const list=$('furnish-storage-list');
    list.replaceChildren();
    if(!warehouseOpen)return;
    for(const item of stored){
      const card=document.createElement('div');
      card.className='furnish-storage-card';
      const title=document.createElement('strong');
      title.textContent=furnitureProduct(item.itemDefinitionId)?.name||
        FURNITURE_CATALOG[item.prefabId].name;
      const status=document.createElement('small');
      status.className='furnish-storage-status';
      const quote=sellMarketItem(game.world.furniture,game.shop,item.instanceId,editorContext());
      status.textContent='На складе · возврат 0 кр. · №'+item.instanceId+
        ' · продажа '+(quote.ok?'+'+quote.amount+' кр.':editorMessage(quote.reason));
      const restore=document.createElement('button');restore.type='button';
      restore.textContent='↩ Разместить';
      restore.addEventListener('click',()=>beginOwnedPlacement('restore',item.instanceId));
      const sell=document.createElement('button');sell.type='button';
      sell.textContent=quote.ok?'Продать · +'+quote.amount:'Продать';
      sell.disabled=!quote.ok;
      sell.addEventListener('click',()=>sellFurniture(item.instanceId));
      card.append(title,status,restore,sell);list.append(card);
    }
  };
  const setEditorView=mode=>{
    if(ownedPlacement)cancelOwnedPlacement(false);
    if(mode==='shop'&&!shopOpen){
      shopPreviousCameraMode=oneFingerMode;
      oneFingerMode='pan';showCameraMode();
      cameraGesture.clear();
    }else if(shopOpen&&mode!=='shop'){
      if(shopPreviousCameraMode){oneFingerMode=shopPreviousCameraMode;showCameraMode();}
      shopPreviousCameraMode=null;cameraGesture.clear();
    }
    shopOpen=mode==='shop';
    warehouseOpen=mode==='warehouse';
    if(!shopOpen){shopPlacing=false;shopPose=null;shopManualPose=false;shopSwipeRawPose=null;}
    $('furniture-editor').dataset.editorView=mode;
    // Reconcile a saved-in-UI filter even when returning from Warehouse/Room.
    // A hidden product must never become buyable after reopening the shop.
    if(shopOpen)renderShopFilteredItems();
    else renderMarket();
    renderWarehouse();renderFurnitureSelection();
  };
  const chooseShopProduct=itemId=>{
    const offer=shopListings.find(x=>x.itemId===itemId);
    shopPlacing=false;shopSelectedItemId=offer?.itemId||null;
    shopSelected=offer?.prefabId||null;
    shopManualPose=false;shopPose=null;shopSwipeRawPose=null;
    clearShopPreviewEntity();
    renderMarket();renderFurnitureSelection();
  };
  // The two native Safari dropdowns are generated from the registry, not an
  // ever-growing list of hardcoded furniture category buttons.
  const addShopFacetOptions=(facet,elementId)=>{
    const selector=$(elementId);
    for(const category of shopCategoryOptions(facet)){
      const option=document.createElement('option');
      option.value=category.id;option.textContent=category.label;
      selector.append(option);
    }
  };
  addShopFacetOptions('room','furnish-room-filter');
  addShopFacetOptions('function','furnish-function-filter');
  // Touch-friendly category rail, independent from room/function facets.
  // Category IDs are registered data; no product-specific UI switches.
  const typeTabs=$('furnish-type-tabs');
  const subtypeTabs=$('furnish-subtype-tabs');
  const buildTypeTab=(category)=>{
    const button=document.createElement('button');
    button.type='button';button.dataset.categoryId=category?.id||'';
    button.textContent=category?((category.icon||'▦')+' '+category.label):'Все';
    button.setAttribute('aria-pressed','false');
    button.addEventListener('click',()=>{
      if(!shopOpen||shopPlacing)return;
      shopTypeCategory=category?.id||null;
      renderShopFilteredItems();renderFurnitureSelection();
    });
    typeTabs.append(button);
  };
  buildTypeTab(null);
  const availableTypeIds=new Set(shopCategoryOptions('type').map(cat=>cat.id));
  for(const category of FURNITURE_SHOP_TYPES)
    if(!category.parentId&&availableTypeIds.has(category.id))
      buildTypeTab(category);
  const syncSubtypes=()=>{
    const selected=FURNITURE_SHOP_TYPES.find(cat=>cat.id===shopTypeCategory);
    const root=selected?.parentId||selected?.id||null;
    for(const tab of typeTabs.querySelectorAll('button'))
      tab.setAttribute('aria-pressed',String(tab.dataset.categoryId===(root||'')));
    subtypeTabs.replaceChildren();
    subtypeTabs.hidden=!root;
    if(!root)return;
    const entries=[{id:root,label:'Все'}].concat(
      FURNITURE_SHOP_TYPES.filter(cat=>cat.parentId===root&&availableTypeIds.has(cat.id)));
    for(const entry of entries){
      const button=document.createElement('button');
      button.type='button';button.textContent=entry.label;
      button.dataset.categoryId=entry.id;
      button.setAttribute('aria-pressed',String(shopTypeCategory===entry.id));
      button.addEventListener('click',()=>{
        if(!shopOpen||shopPlacing)return;
        shopTypeCategory=entry.id;
        renderShopFilteredItems();renderFurnitureSelection();
      });
      subtypeTabs.append(button);
    }
  };
  $('furnish-search').addEventListener('input',event=>{
    if(!shopOpen||shopPlacing)return;
    shopSearchText=event.currentTarget.value||'';
    renderShopFilteredItems();renderFurnitureSelection();
  });
  const renderShopFilteredItems=()=>{
    const visible=selectShopCatalog({
      roomCategoryId:shopRoomCategory,functionCategoryId:shopFunctionCategory,
      typeCategoryId:shopTypeCategory,searchText:shopSearchText
    });
    const ids=new Set(visible.map(item=>item.itemId));
    syncSubtypes();
    for(const button of $('furnish-stock').querySelectorAll('button'))
      button.hidden=!ids.has(button.dataset.itemId);
    $('furnish-filter-count').textContent='Показано '+visible.length+' из '+shopListings.length;
    $('furnish-filter-empty').hidden=visible.length!==0;
    $('furnish-stock').setAttribute('aria-label',
      'Товары для покупки · '+visible.length+' из '+shopListings.length);
    // A filtered-out card cannot remain silently selected for a purchase.
    if(!shopPlacing&&!visible.some(item=>item.itemId===shopSelectedItemId)){
      shopSelectedItemId=visible[0]?.itemId||null;
      shopSelected=visible[0]?.prefabId||null;
      shopPose=null;shopManualPose=false;shopSwipeRawPose=null;
      clearShopPreviewEntity();
    }
    renderMarket();
  };
  $('furnish-room-filter').addEventListener('change',event=>{
    if(!shopOpen||shopPlacing)return;
    shopRoomCategory=event.currentTarget.value||null;
    renderShopFilteredItems();renderFurnitureSelection();
  });
  $('furnish-function-filter').addEventListener('change',event=>{
    if(!shopOpen||shopPlacing)return;
    shopFunctionCategory=event.currentTarget.value||null;
    renderShopFilteredItems();renderFurnitureSelection();
  });
  for(const item of shopListings){
    const button=document.createElement('button');
    button.type='button';button.dataset.prefabId=item.prefabId;
    button.dataset.itemId=item.itemId;
    const name=document.createElement('strong');name.textContent=item.name;
    const skuSketch=buildProductThumbnail(item);
    const cost=document.createElement('small');cost.textContent=item.price+' проб. кр.';
    const effect=document.createElement('small');
    effect.className='furnish-product-effect';
    effect.textContent=item.effectText;
    const qualitySummary=shopQualitySummary(describeObjectQualities(shopQualityRegistry,item.itemId));
    const quality=document.createElement('small');
    quality.className='furnish-product-quality';
    quality.textContent=qualitySummary;
    quality.hidden=!qualitySummary;
    const mark=document.createElement('span');
    mark.className='furnish-selected-mark';mark.textContent='✓ ВЫБРАНО';
    mark.hidden=true;
    button.append(name,cost,effect,mark);
    button.prepend(skuSketch);
    if(qualitySummary)button.append(quality);
    button.setAttribute('aria-pressed','false');
    button.addEventListener('click',()=>{
      if(!furnishMode||!shopOpen||shopPlacing)return;
      chooseShopProduct(item.itemId);
      // Selecting a card does NOT start staging. The fixed action bar shows
      // an explicit «Примерить» button; otherwise the next step is invisible
      // on iPhone when the catalog occupies the scrollable part of the tray.
    });
    $('furnish-stock').append(button);
  }
  renderShopFilteredItems();
  $('furnish-item-select').addEventListener('change',event=>{
    if(!furnishMode||shopOpen||warehouseOpen)return;
    chooseFurniture(event.currentTarget.value||null);
  });
  $('furnish-edit-toggle').addEventListener('click',()=>setEditorView('edit'));
  $('furnish-shop-toggle').addEventListener('click',()=>setEditorView(shopOpen?'edit':'shop'));
  $('furnish-warehouse-toggle').addEventListener('click',()=>setEditorView(warehouseOpen?'edit':'warehouse'));
  $('furnish-preview-turn').addEventListener('click',()=>{
    if(!shopOpen||!shopPlacing||!shopPose)return;
    shopPose=turnSupportPlacement(shopPose);
    shopPose=floorDraft(shopPose,shopPose);
    shopSwipeRawPose=null;shopManualPose=true;renderMarket();
  });
  $('furnish-preview-auto').addEventListener('click',()=>{
    if(!shopOpen||!shopPlacing||!shopSelected)return;
    shopPose=findMarketPlacement(game.world.furniture,game.shop,shopSelectedItemId,editorContext());
    shopSwipeRawPose=null;shopManualPose=false;renderMarket();
  });
  // Monetary furniture edits keep the native editor timeline unadvanced until
  // the existing protected writer confirms the complete native snapshot.
  const currentFurnitureEconomy=()=>editSession?.matches(game.world.furniture,game.shop)&&
    canWriteGameSave()&&lotEditCurrent(furnitureLotEdit);
  function persistFurnitureEconomy(candidate,finance,transaction=null){
    if(!currentFurnitureEconomy()||!finance?.ok)return false;
    const old={furniture:game.world.furniture,shop:game.shop,history:game.financialHistory,biography:game.lifeBiography};
    const restore=()=>{
      game.world.furniture=old.furniture;game.shop=old.shop;game.financialHistory=old.history;
      if(old.biography)game.lifeBiography=old.biography;else delete game.lifeBiography;
    };
    let confirmed=false;
    try{
      game.world.furniture=candidate.world;game.shop=finance.shop;game.financialHistory=finance.financialHistory;
      if(finance.recorded&&transaction?.amount<0){
        const item=candidate.world.instances.find(i=>i.instanceId===candidate.instanceId);
        if(item)recordBiographyHome(game,item,compatibleFurnitureProduct(item.prefabId,item.itemDefinitionId),finance.entry);
      }
      const result=writeGameCandidate(game);
      if(!result.ok){restore();return false;}
      confirmed=true;
    }catch(error){
      if(!confirmed){restore();if(mobR4QA)fenceUncertainBoundWrite();else fenceUncertainV1Write();return false;}
    }
    saveFailureNotified=false;
    try{
      const keys=new Set(biographyFactKeys(game)),added=[...keys].filter(k=>!savedBiographyKeys.has(k));
      savedBiographyKeys=keys;
      if(added.length)toast('Биография · '+BIOGRAPHY_DEFINITIONS[added[0].split(':').at(-1)],{record:false});
    }catch(error){console.warn('Furniture payment presentation failed after commit',error);}
    return true;
  }
  const applyMarketTransaction=(transaction,success)=>{
    if(!currentFurnitureEconomy()){editorFeedback('Баланс или участок изменились. Открой редактор заново.',true);return false;}
    if(!transaction.ok){editorFeedback(editorMessage(transaction.reason),true);return false;}
    const finance=recordFinanceChange(game,transaction.shop,{
      kind:transaction.amount<0?'purchase':transaction.amount>0?'sale':'undo',
      sourceId:transaction.instanceId||'furniture',
      atGameMinute:Math.floor(game.minutes)});
    if(!finance.ok){editorFeedback('Финансовая операция отклонена',true);return false;}
    const result=editSession.transactMarket(transaction,candidate=>persistFurnitureEconomy(candidate,finance,transaction));
    if(!result.ok){editorFeedback(editorMessage(result.reason),true);return false;}
    updateFamilyBalance();refreshLocalMoods();
    for(const id of HOUSEHOLD_IDS)paths[id]={points:null,index:0,id:null};
    updateDecorNodes();renderWarehouse();
    editSelectedId=result.world.instances.some(i=>i.instanceId===result.instanceId)
      ?result.instanceId:null;
    renderFurnitureSelection();renderMarket();
    editorFeedback(success);return true;
  };
  $('furnish-buy').addEventListener('click',()=>{
    if(!furnishMode||!shopOpen||!shopSelected)return;
    if(!shopPlacing){
      const listing=shopListings.find(i=>i.itemId===shopSelectedItemId);
      if(!listing)return;
      // Preview is non-persistent and available at any credit balance;
      // buyMarketItem checks the real balance again at confirmation.
      // Buy enters a NON-persistent 3D placement session, not an instant sale.
      shopPlacing=true;shopPose=null;shopManualPose=false;shopSwipeRawPose=null;
      // Let the edit sheet collapse BEFORE choosing the visible room anchor.
      renderMarket();moveShopPreviewToCamera(true);
      if(isWindowPanel(shopSelectedItemId)&&!quoteWindowMount(game.world.construction,game.world.furniture,shopSelectedItemId,shopPose).ok){
        shopPose=findMarketPlacement(game.world.furniture,game.shop,shopSelectedItemId,editorContext());renderMarket();
      }
      editorFeedback('Размещение: веди предмет по полу одним пальцем, двумя поворачивай камеру, затем «Установить».');
      return;
    }
    if(!shopPose)return;
    // Only this second, explicit confirmation commits money and furniture.
    const ok=applyMarketTransaction(buyMarketItem(game.world.furniture,game.shop,
      shopSelectedItemId,{...shopPose},editorContext()),
      'Куплено и установлено · можно выбрать следующий предмет');
    if(ok){
      shopPlacing=false;shopPose=null;shopManualPose=false;shopSwipeRawPose=null;
      clearShopPreviewEntity();renderMarket();
    }
  });
  $('furnish-place-cancel').addEventListener('click',()=>{
    if(!shopPlacing)return;
    shopPlacing=false;shopPose=null;shopManualPose=false;shopSwipeRawPose=null;
    clearShopPreviewEntity();renderMarket();
    editorFeedback('Расстановка отменена · деньги и дом без изменений');
  });
  $('furnish-store').addEventListener('click',()=>{
    if(!furnishMode||!editSelectedId)return;
    applyMarketTransaction(storeMarketItem(game.world.furniture,game.shop,
      editSelectedId,editorContext()),'На складе · деньги не списаны');
  });
  $('furnish-restore').addEventListener('click',()=>{
    if(editSelectedId)beginOwnedPlacement('restore',editSelectedId);
  });
  const sellFurniture=instanceId=>{
    const item=game.world.furniture.instances.find(i=>i.instanceId===instanceId);
    if(!furnishMode||!item)return;
    const quote=sellMarketItem(game.world.furniture,game.shop,item.instanceId,editorContext());
    if(!quote.ok){editorFeedback(editorMessage(quote.reason),true);return;}
    const name=furnitureProduct(item.itemDefinitionId)?.name||
      FURNITURE_CATALOG[item.prefabId].name;
    const resale=quote.amount; // uses price paid for SKU, or legacy fallback
    if(!window.confirm('Продать «'+name+'» за '+resale+
      ' пробных кредитов? Для отмены есть кнопка ↶.'))return;
    applyMarketTransaction(sellMarketItem(game.world.furniture,game.shop,
      item.instanceId,editorContext()),'Продано · +'+resale+' кредитов');
  };
  $('furnish-sell').addEventListener('click',()=>sellFurniture(editSelectedId));
  $('furnish-protected-shop').addEventListener('click',()=>{
    const item=editorItem(editSelectedId);
    if(item?.prefabId!=='bed')return;
    // M15: take the player to existing bed offers, without a second catalog.
    shopRoomCategory=null;shopFunctionCategory=null;shopTypeCategory=null;
    shopSearchText='кровать';
    $('furnish-search').value=shopSearchText;
    $('furnish-room-filter').value='';
    $('furnish-function-filter').value='';
    setEditorView('shop');renderShopFilteredItems();
    editorFeedback('Выбери и поставь ещё одну кровать, чтобы продать исходную.');
  });
  $('furnish-move').addEventListener('click',()=>{
    if(editSelectedId)beginOwnedPlacement('move',editSelectedId);
  });
  $('furnish-owned-turn').addEventListener('click',()=>{
    if(!ownedPlacement)return;
    ownedPlacement.pose=turnSupportPlacement(ownedPlacement.pose);
    ownedPlacement.pose=floorDraft(ownedPlacement.pose,ownedPlacement.pose);
    ownedSwipeRawPose=null;renderOwnedPlacement();
  });
  $('furnish-owned-auto').addEventListener('click',()=>{
    if(!ownedPlacement)return;
    const pose=findOwnedPlacement(game.world.furniture,game.shop,
      ownedPlacement.kind,ownedPlacement.instanceId,editorContext());
    if(!pose){editorFeedback('Безопасное место не найдено',true);return;}
    ownedPlacement.pose=pose;ownedSwipeRawPose=null;renderOwnedPlacement();
  });
  $('furnish-owned-cancel').addEventListener('click',()=>cancelOwnedPlacement());
  $('furnish-owned-confirm').addEventListener('click',()=>{
    if(!ownedPlacement)return;
    const stage=ownedPlacement,quote=ownedQuote();
    const source=editorItem(stage.instanceId);
    if(!quote?.ok){editorFeedback(editorMessage(quote?.reason),true);return;}
    if(stage.kind==='move'){
      if(source.x===stage.pose.x&&source.z===stage.pose.z&&source.yaw===stage.pose.yaw&&JSON.stringify(source.support??null)===JSON.stringify(stage.pose.support??null))return;
      // The editor is the existing source of truth for reversible movement.
      if(!commitFurniture(stage.instanceId,stage.pose))return;
      ownedPlacement=null;ownedSwipeRawPose=null;syncWindowPlacementWalls();renderFurnitureSelection();
    }else{
      if(!applyMarketTransaction(restoreMarketItem(game.world.furniture,game.shop,
        stage.instanceId,stage.pose,editorContext()),'Со склада · бесплатно'))return;
      ownedPlacement=null;ownedSwipeRawPose=null;
      setEditorView('edit');chooseFurniture(stage.instanceId);
    }
  });
  const commitFurniture=(instanceId,pose)=>{
    if(!editSession||!furnishMode)return false;
    if(!currentFurnitureEconomy()){editorFeedback('Баланс или участок изменились. Открой редактор заново.',true);return false;}
    const result=editSession.commit(instanceId,pose,editorContext(true),{beforeCommit:world=>{
      return persistFurnitureEconomy({world,shop:game.shop},{ok:true,shop:game.shop,financialHistory:game.financialHistory});
    }});
    if(!result.ok){
      editorFeedback(editorMessage(result.reason),true);
      updateDecorNodes();renderFurnitureSelection();return false;
    }
    game.world.furniture=result.world;
    // A free move must not copy the editor's historical wallet to the live root.
    // M5 is causal: moving an instance recalculates both residents' live mood.
    refreshLocalMoods();
    for(const id of HOUSEHOLD_IDS)paths[id]={points:null,index:0,id:null};
    updateDecorNodes();
    renderFurnitureSelection();
    shopPose=null;shopManualPose=false;
    renderMarket();
    editorFeedback(editorLabel(instanceId)+' переставлен · изменения сохранены');
    save(true);
    return true;
  };
  const editorHistory=type=>{
    if(!editSession||!furnishMode)return;
    if(!currentFurnitureEconomy()){editorFeedback('Баланс или участок изменились. Открой редактор заново.',true);return;}
    const persist=candidate=>{
      const finance=recordFinanceChange(game,candidate.shop,{
        kind:type,sourceId:'furniture-revision-'+candidate.world.revision,
        atGameMinute:Math.floor(game.minutes)});
      return persistFurnitureEconomy(candidate,finance);
    };
    const result=type==='undo'?editSession.undo(persist):editSession.redo(persist);
    if(!result.ok){editorFeedback(editorMessage(result.reason),true);return;}
    updateFamilyBalance();renderWarehouse();
    // M5 is causal: moving an instance recalculates both residents' live mood.
    refreshLocalMoods();
    for(const id of HOUSEHOLD_IDS)paths[id]={points:null,index:0,id:null};
    updateDecorNodes();
    renderFurnitureSelection();
    shopPose=null;shopManualPose=false;
    renderMarket();
    editorFeedback(type==='undo'?'Действие отменено':'Действие восстановлено');
  };
  $('furnish-undo').addEventListener('click',()=>editorHistory('undo'));
  $('furnish-redo').addEventListener('click',()=>editorHistory('redo'));
  $('furnish-rotate').addEventListener('click',()=>{
    const item=editorItem(editSelectedId);
    if(!furnishMode||!canMoveFurniture(item))return;
    if(beginOwnedPlacement('move',item.instanceId)){
      ownedPlacement.pose=turnSupportPlacement(ownedPlacement.pose);
      ownedPlacement.pose=floorDraft(ownedPlacement.pose,ownedPlacement.pose);
      renderOwnedPlacement();
    }
  });
  const exitFurniture=()=>{
    if(!furnishMode)return;
    cancelPendingGrab();
    if(ownedPlacement)cancelOwnedPlacement(false);
    editDrag=null;canvas.dataset.furnitureGrab='false';
    cameraGesture.clear();
    furnishMode=false;editSelectedId=null;editSession=null;furnitureLotEdit=null;
    setCameraBuildBounds(CAMERA_LOT_BOUNDS);
    furnitureGhost.enabled=false;marketGhost.enabled=false;
    setEditorView('edit');
    updateDecorNodes();
    document.querySelector('.app-shell').dataset.furnishMode='false';
    $('furniture-editor').hidden=true;
    $('furnish-toggle').setAttribute('aria-pressed','false');
    $('furnish-toggle').setAttribute('aria-label','Войти в режим обстановки');
    // Never mutate manual game.paused. Resume only if it was unpaused before.
    for(const id of HOUSEHOLD_IDS)paths[id]={points:null,index:0,id:null};
    renderPauseButton();renderFurnitureSelection();updateItemLabels();
    save(true);
  };
  const enterFurniture=()=>{
    if(!residentAtHome(game,activeHudResident())){toast('Для редактора выбери жителя дома');return;}
    const lot=currentNativeLot();if(!lot){toast('Участок недоступен');return;}
    const lotBounds=lot.bounds;
    if(furnishMode)return;
    if(intimacyFrame(physicalSocialView(game)).active){
      toast('Сначала завершите личное время вдвоём');return;
    }
    if(dialogueNeedsDecision(game)){
      toast('Сначала выбери ответ или заверши разговор');return;
    }
    furnitureLotEdit=captureNativeLotEdit(game,legacyOwnerTopology);
    if(!furnitureLotEdit)return;
    editSession=createFurnitureEditor(game.world.furniture,game.shop);
    editSession.setValidator(furniture=>{
      const supportGuard=validateSupportHeight(furniture,editorContext().ceilingY);if(!supportGuard.ok)return supportGuard;
      const guard=validateWindowMounts(game.world.construction,furniture);
      return guard.ok?protectPoolFromWorldEdit(game,{furniture}):guard;
    });
    // F5-D.2: reach built rooms across the 32×24 lot while arranging items.
    setCameraBuildBounds({minX:lotBounds.minX+1,maxX:lotBounds.maxX-1,
      minZ:lotBounds.minZ+1,maxZ:lotBounds.maxZ-1,maxDistance:100});
    furnishMode=true;
    document.querySelector('.app-shell').dataset.furnishMode='true';
    $('furniture-editor').hidden=false;
    $('furnish-toggle').setAttribute('aria-pressed','true');
    $('furnish-toggle').setAttribute('aria-label','Выйти из режима обстановки');
    closeTour();closeMindPanel();closeInsightPanel();closeSocialContext();
    select(null);setViewOpen(false);
    conversationTopicPicker=false;sharedPicker=false;branchPicker=false;
    socialMenuCategory=null;queueVisible=false;
    renderQueuePanel(true);renderSocialMenu();renderConversationPanel();
    renderSharedPanel();renderBranchPanel();
    shopPose=null;shopManualPose=false;
    chooseFurniture(null);setEditorView('edit');
    renderPauseButton();
    editorFeedback('Выбери мебель → «Переставить» → укажи место → «Подтвердить». Доступно удержание 0,5 с.');
  };

  // F5-A construction editor: separate transaction history, no change to Buy mode.
  const buildingReason={
    'window-mount-blocks-construction':'На изменяемой стене окно: сначала перенеси его или убери на склад',
    'invalid-rectangle':'Протяни прямоугольник хотя бы 1×1 м',
    'pool-water-overlap':'Нельзя строить дом или стену поверх воды бассейна',
    'pool-landing-blocked':'Постройка перекроет вход или выход из бассейна',
    'pool-exit-unreachable':'После строительства путь к бассейну станет недоступен',
    'pool-editor-required':'Воду и оборудование изменяй только в редакторе бассейна',
    'wall-must-be-straight':'Стена должна идти по прямой оси сетки',
    'outside-floor':'Строить стены можно по контуру построенного пола',
    'lot-bounds':'За границами участка 32×24',
    'protected-legacy-floor':'Исходный пол защищён: пристройку удалять можно',
    'protected-starter-floor':'Пол расширенной исходной комнаты убирается возвратом её стены',
    'resident-on-floor':'На этом месте стоит житель',
    'furniture-on-floor':'На этом месте стоит мебель',
    'resident-blocked':'Стена задевает жителя',
    'wall-not-found':'Нажми на стену, а не на пустой участок',
    'opening-needs-three-wall-sections':'Для проёма нужны три соседние секции стены',
    'opening-overlap':'На выбранном участке уже есть дверь или окно',
    'wall-has-opening':'Сначала убери проём, затем стену',
    'opening-not-found':'Здесь нет двери или окна',
    'wall-intersects-furniture':'Стена пересекает мебель. Сначала переставь предмет',
    'furniture-on-floor':'Сперва убери мебель с участка',
    'invalid-wall-move':'Перетащи выбранную стену перпендикулярно от неё',
    'starter-minimum':'Исходную стену можно сужать только до первоначального размера комнаты',
    'starter-strip-occupied':'Пол пристройки занят новой стеной: сначала убери её',
    'wall-already-exists':'Здесь уже есть другая стена',
    'empty-history':'Нет изменений для отмены',
    'unchanged':'Здесь уже всё построено',
    'inaccessible-essential':'После перестройки житель не дойдёт до важных предметов',
    'finish-needs-floor':'Отделку пола можно положить только на построенный пол',
    'invalid-finish-target':'Выбери нужную поверхность: пол или стену',
    'unknown-finish':'Этот вариант покрытия недоступен',
    'unknown-opening-style':'Неизвестный вариант проёма',
    'wall-has-decor':'На этом участке висит картина или полка · выбери свободный участок',
      'mounted-light-blocks-construction':'Сначала перенеси или убери светильник с изменяемой стены',
    'starter-opening-outside':'Сначала убери проём или отверстие на удаляемой полосе стены',
    'opening-needs-wall-space':'Для этого широкого проёма нужны четыре свободных секции стены',
    'opening-style-unavailable':'Выбери дизайн двери, окна или арки',
    'invalid-roof-rectangle':'Для секции крыши протяни область хотя бы 2×2 м',
    'roof-needs-floor':'Под крышей должен быть построенный пол. Сначала убери крышу перед сносом пола',
    'roof-overlap':'Секции крыши не должны перекрываться',
    'roof-too-complex':'Слишком сложный контур: укрой отдельными секциями',
    'roof-not-found':'Коснись существующей секции крыши',
    'unknown-roof-style':'Выбери форму, материал, уклон и свес крыши',
    'unknown-wall-height':'Выбери одну из трёх высот стен',
    'unknown-facade':'Выбери облицовку фасада',
    'invalid-facade-scope':'Выбери весь фасад или одну стену',
    'not-exterior-wall':'Нужна наружная стена: включи «Стены ↑» и коснись внешнего контура',
    'unknown-porch':'Выбери камень, дерево или кирпич',
    'porch-needs-door':'Для крыльца нужна настоящая наружная дверь',
    'porch-needs-exterior-door':'Дверь должна выходить наружу, на свободный участок',
    'porch-overlap':'Здесь уже есть входная площадка',
    'porch-exists':'У этой двери уже построено крыльцо',
    'porch-not-found':'Коснись двери с построенным крыльцом',
    'porch-intersects-furniture':'Крыльцо пересекает предмет мебели',
    'too-many-porches':'На участке слишком много крылец',
    'room-not-found':'Коснись пола существующей комнаты',
    'room-protected':'Первоначальный дом можно копировать как пустую планировку, но нельзя переносить целиком',
    'room-not-rectangular':'Выбери прямоугольную комнату без выступов и внутренних перегородок',
    'room-not-enclosed':'Нужна комната с четырьмя настоящими стенами',
    'room-has-furniture':'Нельзя перенести комнату с непереносимыми предметами',
    'room-item-fixed':'Есть встроенный предмет, который нельзя перенести вместе с комнатой',
    'room-item-busy':'Мебель используется или запланирована в очереди действий',
    'room-item-crosses-wall':'Часть мебели выступает за пределы комнаты',
    'room-item-bounds':'Мебель не помещается в допустимые границы участка',
    'room-item-outside':'После поворота мебель выходит за стену комнаты',
    'room-item-collision':'На новом месте мебель столкнётся с другим предметом',
    'room-item-unreachable':'После переноса к одному из предметов нельзя подойти',
    'room-has-art':'На стене есть картина: перенос с сохранением её привязки — следующий этап',
    'room-has-resident':'Житель находится в комнате. Попроси его выйти перед изменением',
    'room-shared-opening':'Проём соединяет несколько помещений — сначала измени его',
    'room-shared-boundary':'Комната соединена с другим полом. Пока её можно копировать, переносить — только отдельную',
    'room-has-porch':'Для переноса комнаты сначала убери крыльцо; при копировании оно остаётся у исходной двери',
    'room-has-manual-roof':'Сначала убери отдельную секцию крыши над комнатой',
    'partition-wall-not-found':'Коснись настоящей общей стены двух соседних комнат',
    'partition-needs-two-rooms':'Здесь наружная стена. Для объединения нужна стена между комнатами',
    'partition-already-connected':'Это уже одно помещение: перегородка не разделяет две комнаты',
    'partition-legacy-wall':'Эта часть исходного дома имеет старую стену и декор. Пока объединяй через новые общие стены',
    'partition-partial-opening':'Проём пересекает границу выбранной стены; сначала измени его',
    'partition-has-porch':'Сначала убери крыльцо с затронутой двери',
    'partition-has-art':'На перегородке картина: сначала сними её в инвентарь',
    'room-target-overlap':'На новом месте уже есть пол или стены',
    'room-target-occupied':'Новое место пересекает мебель или жителя',
    'invalid-room-placement':'Выбери свободное место на участке для комнаты'
  };
  const buildFeedback=(msg,invalid=false)=>{
    $('build-feedback').textContent=msg;
    $('build-feedback').dataset.invalid=String(invalid);
  };
  const buildHistoryButtons=()=>{
    const state=buildSession?.state();
    $('build-undo').disabled=!state?.canUndo;
    $('build-redo').disabled=!state?.canRedo;
  };
  const buildSnap=pt=>({x:Math.round(pt.x*2)/2,z:Math.round(pt.z*2)/2});
  const buildContext=()=>({residents:residentSceneOccupants(game).map(({x,z})=>({x,z})),
    furniture:game.world.furniture.instances,
    furnitureBoxes:game.world.furniture.instances.filter(item=>item.location==='home'&&
      !FURNITURE_CATALOG[item.prefabId].walkThrough)
      .map(item=>({instanceId:item.instanceId,...instanceRect(item,FURNITURE_CATALOG[item.prefabId].footprint)})),
    lockedInstanceIds:lockedFurnitureIds(),
    // H5b paintings are permanent objects. Forbid placing a real opening
    // underneath a hanging work rather than silently losing its wall anchor.
    wallDecor:allArtwork().map((work,index)=>{
      const item=game.world.furniture.instances.find(i=>i.instanceId===work.easelInstanceId);
      const origin=work.origin||(item?{x:item.x,z:item.z,yaw:item.yaw}:null);
      const pose=artworkDisplayPose(work,index,origin,game.world.construction);
      return pose?{x:pose.x,z:pose.z,radius:.46}:null;
    }).filter(Boolean)});
  const buildProposal=cmd=>{
    const candidate=cmd?.type==='room-relocate'
      ?proposeFurnishedRoomMove(game.world,cmd,buildContext())
      :proposeConstructionEdit(game.world.construction,cmd,buildContext());
    if(!candidate.ok)return candidate;
    const guard=mountedFixturesSurviveEdit(game.world.construction,candidate.world,
      candidate.furniture||game.world.furniture);
    if(!guard.ok)return guard;
    const windowGuard=validateWindowMounts(candidate.world,candidate.furniture||game.world.furniture);
    if(!windowGuard.ok)return windowGuard;
    const supportGuard=validateSupportHeight(candidate.furniture||game.world.furniture,BUILD_WALL_HEIGHTS[candidate.world.wallHeightClass||'normal'].value);
    if(!supportGuard.ok)return supportGuard;
    const poolGuard=protectPoolFromWorldEdit(game,{
      construction:candidate.world,furniture:candidate.furniture||game.world.furniture});
    return poolGuard.ok?candidate:poolGuard;
  };
  const buildCommand=(from,to)=>{
    if(buildTool==='roof-add')return {type:'roof-add',from,to,...roofChoice};
    if(buildTool!=='wall')return {type:buildTool,from,to};
    // Deliberate axis lock: imperfect diagonal touch still draws a straight wall.
    const straight=Math.abs(to.x-from.x)>=Math.abs(to.z-from.z)
      ?{x:to.x,z:from.z}:{x:from.x,z:to.z};
    return {type:'wall',from,to:straight};
  };
  const showBuildGhost=(from,to)=>{
    if(!from||!to||!['room','floor','wall','remove-floor','move-wall','roof-add'].includes(buildTool)){
      buildGhost.enabled=false;return;
    }
    const command=buildTool==='move-wall'
      ?{type:'move-wall',edgeId:buildDrag?.wallEdge?.id,
        deltaI:buildDrag?.wallEdge?.axis==='v'?Math.round((to.x-from.x)*2):0,
        deltaJ:buildDrag?.wallEdge?.axis==='h'?Math.round((to.z-from.z)*2):0}
      :buildCommand(from,to);
    const result=buildProposal(command);
    const x=(from.x+to.x)/2,z=(from.z+to.z)/2;
    buildGhost.enabled=true;
    buildGhost.setPosition(x,.084,z);
    const dx=Math.abs(to.x-from.x),dz=Math.abs(to.z-from.z);
    buildGhost.setLocalScale(Math.max(.12,dx),.09,Math.max(.12,dz));
    buildFeedback(result.ok?'Отпусти палец для предварительного просмотра':buildingReason[result.reason]||result.reason,!result.ok);
  };
  const applyBuildChange=(result,label)=>{
    if(!result.ok){buildFeedback(buildingReason[result.reason]||result.reason,true);return false;}
    game.world.construction=result.world;
    if(result.furniture){
      game.world.furniture=result.furniture;
      updateDecorNodes();
      refreshLocalMoods();
    }
    // IDs of moved wall segments change, so never leave an obsolete selection.
    selectedBuildWall=null;
    if(pendingBuild?.type==='room-relocate'){
      selectedBuildRoom=null;selectedBuildRoomInfo=null;
      $('build-room-label').textContent='Коснись комнаты, чтобы выбрать её';
    }
    buildWallMarker.enabled=false;
    $('build-wall-controls').hidden=true;
    for(const id of HOUSEHOLD_IDS)paths[id]={points:null,index:0,id:null};
    syncConstructionRender(true);
    // C3 mount heights follow the actual wall profile after edits and undo/redo.
    updateDecorNodes();
    buildHistoryButtons();
    save(true);
    buildFeedback(label);
    return true;
  };
  const buildEdit=cmd=>{
    if(!buildSession||!lotEditCurrent(buildLotEdit)){buildFeedback('Участок изменился. Открой редактор заново.',true);return false;}
    const candidate=buildProposal(cmd);
    if(!candidate.ok){buildFeedback(buildingReason[candidate.reason]||candidate.reason,true);return false;}
    // Verify the essential pathways from BOTH residents after each transaction.
    const candidateLayout={furniture:candidate.furniture||game.world.furniture,
      construction:candidate.world,outdoors:game.world.outdoors};
    for(const id of HOUSEHOLD_IDS){
      const actor=getActor(game,id);
      for(const action of ['fridge','shower','toilet','bed']){
        const point=furnitureActionApproach(game.world,action);
        if(point&&!findPath(actor.position,point,candidateLayout)){
          buildFeedback(buildingReason['inaccessible-essential'],true);return false;
        }
      }
    }
    const applied=buildSession.commit(cmd,buildContext());
    return applyBuildChange(applied,applied.movedIds?.length
      ?'Комната и '+applied.movedIds.length+' предмет(ов) перенесены · сохранено'
      :'Планировка изменена · сохранено');
  };
  const clearBuildPending=()=>{
    pendingBuild=null;$('build-pending').hidden=true;buildGhost.enabled=false;
  };
  const stageBuild=cmd=>{
    const preview=buildProposal(cmd);
    if(!preview.ok){
      buildFeedback(buildingReason[preview.reason]||preview.reason,true);
      return false;
    }
    pendingBuild=cmd;$('build-pending').hidden=false;
    const previewLabel=describeBuildPreview(cmd);
    $('build-pending-title').textContent=previewLabel.title+(previewLabel.detail?' · '+previewLabel.detail:'');
    $('build-apply').textContent=previewLabel.action;
    buildFeedback((previewLabel.detail?previewLabel.detail+' · ':'')+
      'Предпросмотр готов · подтвердить или отменить');
    return true;
  };
  $('build-apply').addEventListener('click',()=>{
    if(!pendingBuild)return;
    const committed=buildEdit(pendingBuild);
    if(committed)clearBuildPending();
  });
  $('build-cancel').addEventListener('click',()=>{
    clearBuildPending();buildFeedback('Изменение отменено · сохранение не затронуто');
  });
  const resetBuildWallSelection=()=>{
    selectedBuildWall=null;
    buildWallMarker.enabled=false;
    $('build-wall-controls').hidden=true;
  };
  const selectBuildWall=wall=>{
    resetBuildWallSelection();
    if(!wall){buildFeedback('Коснись стены в 3D, чтобы выбрать и перенести её',true);return;}
    selectedBuildWall=wall.id;
    const x=wall.axis==='h'?(wall.i+.5)*.5:wall.i*.5;
    const z=wall.axis==='v'?(wall.j+.5)*.5:wall.j*.5;
    buildWallMarker.setPosition(x,.30,z);
    buildWallMarker.setLocalScale(wall.axis==='h'?.55:.19,.56,wall.axis==='v'?.55:.19);
    buildWallMarker.enabled=true;
    $('build-wall-controls').hidden=false;
    const outward=constructionWallOutward(game.world.construction,wall.id);
    $('build-wall-expand').disabled=outward===null;
    $('build-wall-contract').disabled=outward===null||
      Boolean(wall.starterSide&&starterShellOffset(game.world.construction,wall.starterSide)===0);
    $('build-wall-label').textContent=outward===null
      ?'Межкомнатная стена · проведи пальцем перпендикулярно стене'
      :'Стена выбрана · перетащи или нажми +0,5 м для расширения';
    buildFeedback(outward===null?'Это внутренняя стена. Перетащи её в нужную сторону':
      'Для увеличения комнаты нажми «+0,5 м наружу» или перетащи стену');
  };
  const shiftSelectedBuildWall=(sign)=>{
    if(!selectedBuildWall)return;
    const wall=game.world.construction.wallEdges.find(w=>w.id===selectedBuildWall)||
      starterShellSegments(game.world.construction).find(w=>w.id===selectedBuildWall);
    if(!wall){resetBuildWallSelection();return;}
    const outward=constructionWallOutward(game.world.construction,wall.id);
    if(outward===null){buildFeedback('У межкомнатной стены нет внешней стороны: используй перетаскивание',true);return;}
    const delta=outward*sign;
    stageBuild({type:'move-wall',edgeId:wall.id,
      deltaI:wall.axis==='v'?delta:0,
      deltaJ:wall.axis==='h'?delta:0});
  };
  $('build-wall-expand').addEventListener('click',()=>shiftSelectedBuildWall(1));
  $('build-wall-contract').addEventListener('click',()=>shiftSelectedBuildWall(-1));
  $('build-wall-deselect').addEventListener('click',resetBuildWallSelection);
   const buildHeightChoices=$('build-height-choices');
  const refreshWallHeightChoices=()=>{
    buildHeightChoices.replaceChildren();
    for(const [id,option] of Object.entries(BUILD_WALL_HEIGHTS)){
      const btn=document.createElement('button');
      btn.type='button';btn.dataset.wallHeight=id;btn.textContent=option.label;
      btn.setAttribute('aria-pressed',String((game.world.construction.wallHeightClass||'normal')===id));
      btn.addEventListener('click',()=>{
        stageBuild({type:'set-wall-height',heightClass:id});
        refreshWallHeightChoices();
      });
      buildHeightChoices.appendChild(btn);
    }
  };
  const porchChoices=$('build-porch-choices');
  const refreshPorchChoices=()=>{
    porchChoices.replaceChildren();
    for(const [id,choice] of Object.entries(BUILD_PORCH_FINISHES)){
      const btn=document.createElement('button');
      btn.type='button';btn.dataset.porchFinish=id;
      const chip=document.createElement('span');chip.className='build-roof-color';
      chip.style.background=choice.color;
      btn.append(chip,document.createTextNode(choice.label));
      btn.setAttribute('aria-pressed',String(porchMaterial===id));
      btn.addEventListener('click',()=>{
        porchMaterial=id;refreshPorchChoices();
        buildFeedback('Материал крыльца: '+choice.label+' · коснись двери');
      });
      porchChoices.appendChild(btn);
    }
    $('build-porch-depth').value=String(porchDepth);
  };
  $('build-porch-depth').addEventListener('change',event=>{
    const v=Number(event.target.value);
    if([2,3,4].includes(v))porchDepth=v;
  });
  const buildFinishPalette=$('build-finish-colors');
  const refreshBuildFinishes=()=>{
    const kind=buildTool.startsWith('paint-facade')?'facade':
      buildTool==='paint-wall'?'wall':
      buildTool.startsWith('paint-ceiling')?'ceiling':'floor';
    const selected=kind==='facade'?finishFacade:
      kind==='wall'?finishWall:kind==='ceiling'?finishCeiling:finishFloor;
    buildFinishPalette.replaceChildren();
    for(const [id,definition] of Object.entries(kind==='facade'?BUILD_FACADE_FINISHES:BUILD_FINISHES[kind])){
      const button=document.createElement('button');
      button.type='button';button.className='build-finish-swatch';
      button.dataset.finishId=id;
      button.setAttribute('aria-pressed',String(selected===id));
      button.setAttribute('aria-label',definition.label);
      const chip=document.createElement('span');chip.style.background=definition.color;
      chip.className='build-finish-chip';
      const title=document.createElement('small');title.textContent=definition.label;
      button.append(chip,title);
      button.addEventListener('click',()=>{
        if(kind==='facade')finishFacade=id;
        else if(kind==='wall')finishWall=id;
        else if(kind==='ceiling')finishCeiling=id;
        else finishFloor=id;
        refreshBuildFinishes();
        if(kind==='facade'&&buildTool==='paint-facade-all')
          stageBuild({type:'paint-facade',scope:'all',materialId:finishFacade});
        else buildFeedback('Материал выбран: '+definition.label+' · коснись поверхности');
      });
      buildFinishPalette.appendChild(button);
    }
    $('build-finish-side-label').hidden=kind!=='wall';
    $('build-finish-side').value=finishSide;
    $('build-finish-label').textContent=kind==='facade'?'Наружная отделка фасада':
      kind==='wall'?'Покрытие стен':kind==='ceiling'?'Покрытие потолка':'Покрытие пола';
    $('build-finish-tip').textContent=kind==='facade'
      ?'Фасад независим от внутренних обоев. Рельеф — авторская процедурная геометрия.'
      :kind==='wall'
      ?'Полосы и панели рисуются процедурно на обеих сторонах стены.'
      :kind==='ceiling'?'Для просмотра включи «Потолок».'
      :'Направление досок и мозаика — отдельные образцы.';
  };
  $('build-finish-side').addEventListener('change',event=>{finishSide=event.target.value;});
  const roofStylesRoot=$('build-roof-styles'),roofMaterialsRoot=$('build-roof-materials');
  const stageRoofSettings=()=>{
    if(buildTool==='roof-auto')stageBuild({type:'roof-auto',...roofChoice});
    else if(buildTool==='roof-edit'&&selectedBuildRoof)
      stageBuild({type:'roof-update',id:selectedBuildRoof.id,...roofChoice});
    else buildFeedback('Форма выбрана · отметь участок крыши');
  };
  const refreshBuildRoofs=()=>{
    const make=(root,registry,key)=>{
      root.replaceChildren();
      for(const [id,info] of Object.entries(registry)){
        const button=document.createElement('button');
        button.type='button';button.dataset.roofChoice=id;
        button.setAttribute('aria-pressed',String(roofChoice[key]===id));
        button.textContent=info.label;
        if(info.color){
          const chip=document.createElement('span');chip.style.background=info.color;
          chip.className='build-roof-color';button.prepend(chip);
        }
        button.addEventListener('click',()=>{
          roofChoice[key]=id;refreshBuildRoofs();stageRoofSettings();
        });
        root.appendChild(button);
      }
    };
    make(roofStylesRoot,ROOF_STYLES,'styleId');
    make(roofMaterialsRoot,ROOF_MATERIALS,'materialId');
    $('build-roof-pitch').value=String(roofChoice.pitch);
    $('build-roof-eaves').value=String(roofChoice.eaves);
    $('build-roof-tip').textContent=buildTool==='roof-edit'
      ?selectedBuildRoof?'Секция выбрана · поменяй форму, цвет, уклон или свес и примени':
        'Коснись секции крыши в 3D, затем изменяй параметры.'
      :buildTool==='roof-add'?'Протяни над построенным полом прямоугольник от 2×2 м.'
      :buildTool==='roof-remove'?'Коснись крыши, чтобы снять только её секцию.'
      :buildTool==='roof-clear'?'Удаляем все секции крыши только после подтверждения.'
      :'Построит кровлю по существующему полу. Изменения требуют подтверждения.';
  };
  for(const [id,key] of [['build-roof-pitch','pitch'],['build-roof-eaves','eaves']])
    $(id).addEventListener('change',event=>{
      const value=Number(event.target.value);
      if((key==='pitch'?ROOF_PITCHES:ROOF_EAVES).includes(value)){
        roofChoice[key]=value;stageRoofSettings();
      }
    });
  const buildOpeningPalette=$('build-opening-variants');
  const refreshBuildOpenings=()=>{
    const replace=buildTool==='change-opening';
    const family=replace?'':buildTool;
    buildOpeningPalette.replaceChildren();
    $('build-opening-label').textContent=replace
      ?selectedBuildOpening?'Выбери замену для проёма':'Сначала коснись существующей двери, окна или арки'
      :family==='door'?'Выбери дверь':family==='window'?'Выбери окно':'Выбери арку';
    for(const [id,variant] of Object.entries(BUILD_OPENING_STYLES)){
      if(!replace&&variant.type!==family)continue;
      const button=document.createElement('button');
      button.type='button';button.className='build-opening-variant';
      button.dataset.openingStyle=id;
      button.textContent=variant.label;
      button.disabled=replace&&!selectedBuildOpening;
      const active=replace
        ?selectedBuildOpening&&selectedBuildOpening.styleId===id
        :openingChoice[family]===id;
      button.setAttribute('aria-pressed',String(Boolean(active)));
      button.addEventListener('click',()=>{
        if(replace){
          if(!selectedBuildOpening)return;
          const candidate={type:'change-opening',id:selectedBuildOpening.id,styleId:id};
          if(stageBuild(candidate)){
            selectedBuildOpening={...selectedBuildOpening,styleId:id};
            refreshBuildOpenings();
          }
        }else{
          openingChoice[family]=id;
          refreshBuildOpenings();
          buildFeedback('Выбрано: '+variant.label+' · коснись стены для установки');
        }
      });
      buildOpeningPalette.appendChild(button);
    }
  };
  // UX-03: tool groups are a transient view of the original 31 command buttons.
  // Switching a tab does not commit, discard, or change a staged ConstructionWorld edit.
  const showBuildView=open=>{
    $('build-view-panel').hidden=!open;
    $('build-view-trigger').setAttribute('aria-expanded',String(open));
  };
  const showBuildGroup=id=>{
    if(!BUILD_TOOL_GROUPS.some(group=>group.id===id))return;
    document.querySelectorAll('[data-build-group-tab]').forEach(button=>
      button.setAttribute('aria-pressed',String(button.dataset.buildGroupTab===id)));
    document.querySelectorAll('#build-tools [data-build-tool]').forEach(button=>{
      button.hidden=button.dataset.buildGroup!==id;
    });
    showBuildView(false);
  };
  document.querySelectorAll('[data-build-group-tab]').forEach(button=>
    button.addEventListener('click',()=>showBuildGroup(button.dataset.buildGroupTab)));
  $('build-view-trigger').addEventListener('click',()=>
    showBuildView($('build-view-panel').hidden));
  const setBuildTool=type=>{
    clearBuildPending();resetBuildWallSelection();
    selectedBuildRoom=null;selectedBuildRoomInfo=null;buildRoomRotation=0;
    $('build-room-label').textContent='Коснись прямоугольной комнаты для выбора';
    $('build-room-turn').textContent='⟳ Поворот 0°';
    selectedBuildOpening=null;selectedBuildRoof=null;
    buildTool=type;buildDrag=null;cameraGesture.clear();
    if(buildGroupForTool(type)!=='view')showBuildGroup(buildGroupForTool(type));
    const selectedButton=document.querySelector('[data-build-tool="'+type+'"]');
    $('build-active-tool').textContent='Инструмент: '+
      (selectedButton?.textContent?.replace(/^[^A-Za-zА-Яа-яЁё0-9]+/,'').trim()||type);
    const wantRoof=type.startsWith('roof-')||(type==='camera'&&roofPreview);
    if(roofPreview!==wantRoof){
      roofPreview=wantRoof;
      $('build-roof-toggle').setAttribute('aria-pressed',String(roofPreview));
      syncConstructionRender(true);
    }
    const wantCeiling=type.startsWith('paint-ceiling');
    if(wantCeiling!==ceilingPreview){
      ceilingPreview=wantCeiling;
      $('build-ceiling-toggle').setAttribute('aria-pressed',String(ceilingPreview));
      syncConstructionRender(true);
    }
    $('build-editor').dataset.tool=type;
    const finishes=['paint-floor','paint-room','paint-wall','paint-ceiling-room',
      'paint-ceiling-tile','sample-finish','paint-facade','paint-facade-all'];
    $('build-finish-picker').hidden=!finishes.includes(type);
    if(finishes.includes(type))refreshBuildFinishes();
    const openings=['door','window','arch','change-opening'];
    $('build-opening-picker').hidden=!openings.includes(type);
    if(openings.includes(type))refreshBuildOpenings();
    $('build-room-controls').hidden=!['room-duplicate','room-relocate'].includes(type);
    $('build-roof-picker').hidden=!type.startsWith('roof-');
    if(type.startsWith('roof-'))refreshBuildRoofs();
    $('build-height-picker').hidden=type!=='wall-height';
    if(type==='wall-height')refreshWallHeightChoices();
    $('build-porch-picker').hidden=type!=='porch-add';
    if(type==='porch-add')refreshPorchChoices();
    if(type.startsWith('paint-facade')||type.startsWith('porch-')){
      constructionWallMode='up';
      document.querySelectorAll('[data-build-walls]').forEach(btn=>
        btn.setAttribute('aria-pressed',String(btn.dataset.buildWalls==='up')));
      syncConstructionRender(true);
    }
    document.querySelectorAll('[data-build-tool]').forEach(btn=>
      btn.setAttribute('aria-pressed',String(btn.dataset.buildTool===type)));
    const tips={
      camera:'Свайп одним пальцем — перемещение камеры; двумя — поворот и масштаб',
      'move-wall':'Коснись любой стены дома — старой или новой — и перенеси её пальцем либо кнопкой +0,5 м.',
      room:'Протяни прямоугольник новой комнаты и нажми «Применить»',
      'room-duplicate':'Выбери даже исходную комнату, затем место для копии. Для большой исходной комнаты поверни копию на 90° и ставь справа от дома; мебель, картины и крыльцо остаются в оригинале.',
      'room-relocate':'Коснись отдельной комнаты с мебелью, затем нового места. Мебель переместится вместе со стенами. Картины на стене защищены.',
      'room-join':'Коснись общей стены двух соседних помещений: целая непрерывная перегородка будет убрана одним действием. Картину сначала сними; дверь или окно на перегородке исчезнет вместе с ней. Для разделения пользуйся инструментом «Стена».',
      floor:'Протяни область, чтобы увеличить пол без перегородки',
      wall:'Протяни по прямой, чтобы построить стену',
      door:'Выбери дизайн и коснись стены для установки двери',
      window:'Выбери дизайн и коснись стены для установки окна',
      arch:'Выбери дизайн и коснись стены для открытой арки',
      'change-opening':'Коснись установленного проёма, затем выбери новый дизайн',
      'erase-wall':'Коснись стены для демонтажа',
      'remove-opening':'Коснись двери, окна или арки для удаления',
      'remove-floor':'Протяни область пола, которую нужно убрать',
      'paint-floor':'Выбери покрытие и коснись одной плитки пола. Затем «Применить».',
      'paint-room':'Выбери покрытие и коснись комнаты — зальём весь её пол.',
      'paint-wall':'Выбери обои или панели, затем коснись любой стены.',
      'paint-ceiling-room':'Выбери цвет и коснись пола комнаты — отделаем потолок над ней.',
      'paint-ceiling-tile':'Выбери цвет и коснись плитки — отделаем потолок над ней.',
      'sample-finish':'Пипетка: коснись уже отделанной поверхности, чтобы взять её покрытие.',
      'paint-facade':'Выбери наружное покрытие и коснись секции внешней стены.',
      'paint-facade-all':'Выбери покрытие для всего наружного фасада, затем «Применить».',
      'wall-height':'Выбери физическую высоту стен: потолки и крыши адаптируются.',
      'porch-add':'Выбери материал, глубину, затем коснись настоящей наружной двери.',
      'porch-remove':'Коснись двери с крыльцом, чтобы убрать входную площадку.',
      'roof-auto':'Подберём крышу под весь дом. Выбери форму и нажми «Применить».',
      'roof-add':'Протяни прямоугольник над полом для отдельной секции крыши.',
      'roof-edit':'Коснись крыши, чтобы выбрать секцию и изменить её дизайн.',
      'roof-remove':'Коснись секции крыши для её демонтажа.',
      'roof-clear':'Уберём все крыши после нажатия «Применить».'
    };
    $('build-instruction').textContent=tips[type]||'Выбери инструмент';
    buildFeedback(tips[type]||'Готово');
    if(type==='roof-auto')stageBuild({type:'roof-auto',...roofChoice});
    if(type==='roof-clear')stageBuild({type:'roof-clear'});
    if(type==='paint-facade-all')
      stageBuild({type:'paint-facade',scope:'all',materialId:finishFacade});
  };
  $('build-room-turn').addEventListener('click',()=>{
    buildRoomRotation=(buildRoomRotation+90)%360;
    $('build-room-turn').textContent='⟳ Поворот '+buildRoomRotation+'°';
    clearBuildPending();
    buildFeedback(selectedBuildRoom?'Поворот '+buildRoomRotation+'° · коснись нового места':'Сначала выбери комнату');
  });
  $('build-room-reset').addEventListener('click',()=>{
    selectedBuildRoom=null;selectedBuildRoomInfo=null;clearBuildPending();
    $('build-room-label').textContent='Коснись прямоугольной комнаты для выбора';
    buildFeedback('Выделение снято · выбери другую комнату');
  });
  document.querySelectorAll('[data-build-tool]').forEach(btn=>
    btn.addEventListener('click',()=>setBuildTool(btn.dataset.buildTool)));
  document.querySelectorAll('[data-build-walls]').forEach(btn=>
    btn.addEventListener('click',()=>{
      constructionWallMode=btn.dataset.buildWalls;
      document.querySelectorAll('[data-build-walls]').forEach(element=>
        element.setAttribute('aria-pressed',String(element===btn)));
      syncConstructionRender(true);updateDecorNodes();
      buildFeedback('Видимость стен: '+btn.textContent);
    }));
  $('build-roof-toggle').addEventListener('click',()=>{
    roofPreview=!roofPreview;
    $('build-roof-toggle').setAttribute('aria-pressed',String(roofPreview));
    if(roofPreview&&ceilingPreview){
      ceilingPreview=false;
      $('build-ceiling-toggle').setAttribute('aria-pressed','false');
    }
    syncConstructionRender(true);
    buildFeedback(roofPreview?'Крыша показана для внешнего осмотра':
      'Крыша скрыта, интерьер виден');
  });
  $('build-ceiling-toggle').addEventListener('click',()=>{
    ceilingPreview=!ceilingPreview;
    $('build-ceiling-toggle').setAttribute('aria-pressed',String(ceilingPreview));
    syncConstructionRender(true);
    buildFeedback(ceilingPreview?'Потолок виден':'Потолок скрыт для обзора комнат');
  });
  for(const type of ['undo','redo'])$('build-'+type).addEventListener('click',()=>{
    clearBuildPending();
    if(!buildSession||!lotEditCurrent(buildLotEdit)){buildFeedback('Участок изменился. Открой редактор заново.',true);return;}
    const result=buildSession[type]();
    applyBuildChange(result,type==='undo'?'Стройка отменена':'Стройка возвращена');
  });
  const exitBuild=()=>{
    if(!buildMode)return;
    buildMode=false;ceilingPreview=false;roofPreview=false;selectedBuildRoof=null;
    // Wall cutaway is camera UI state, not persisted building geometry.
    constructionWallMode='cut';
    document.querySelectorAll('[data-build-walls]').forEach(btn=>
      btn.setAttribute('aria-pressed',String(btn.dataset.buildWalls==='cut')));
    $('build-roof-toggle').setAttribute('aria-pressed','false');
    $('build-ceiling-toggle').setAttribute('aria-pressed','false');
    buildDrag=null;buildSession=null;buildLotEdit=null;clearBuildPending();resetBuildWallSelection();
    cameraGesture.clear();setCameraBuildBounds(CAMERA_LOT_BOUNDS);
    if(buildPreviousView)setView(buildPreviousView);
    buildPreviousView=null;
    $('build-editor').hidden=true;
    $('build-toggle').setAttribute('aria-pressed','false');
    document.querySelector('.app-shell').dataset.buildMode='false';
    lotGround.enabled=!(game.world?.outdoors?.pools||[]).some(p=>p.cells?.length);
    for(const id of HOUSEHOLD_IDS)paths[id]={points:null,index:0,id:null};
    syncConstructionRender(true);updateDecorNodes();renderPauseButton();save(true);
  };
  const enterBuild=()=>{
    if(!residentAtHome(game,activeHudResident())){toast('Для редактора выбери жителя дома');return;}
    const lot=currentNativeLot();if(!lot){toast('Участок недоступен');return;}
    const lotBounds=lot.bounds;
    if(buildMode)return;
    if(intimacyFrame(physicalSocialView(game)).active||dialogueNeedsDecision(game)){
      toast('Сначала закончи текущее взаимодействие');return;
    }
    if(furnishMode)exitFurniture();
    buildLotEdit=captureNativeLotEdit(game,legacyOwnerTopology);
    if(!buildLotEdit)return;
    buildSession=createHouseholdConstructionEditor(game.world.construction,game.world.furniture);
    buildSession.setValidator((construction,furniture)=>{
      const supportGuard=validateSupportHeight(furniture,BUILD_WALL_HEIGHTS[construction.wallHeightClass||'normal'].value);if(!supportGuard.ok)return supportGuard;
      const guard=validateWindowMounts(construction,furniture);
      return guard.ok?protectPoolFromWorldEdit(game,{construction,furniture}):guard;
    });
    // Never retain the previously selected drawing tool between sessions:
    // one-finger swipes must always pan when Build first opens.
    buildTool='camera';ceilingPreview=false;roofPreview=false;selectedBuildRoof=null;
    constructionWallMode='cut';
    document.querySelectorAll('[data-build-walls]').forEach(btn=>
      btn.setAttribute('aria-pressed',String(btn.dataset.buildWalls==='cut')));
    $('build-roof-toggle').setAttribute('aria-pressed','false');
    $('build-ceiling-toggle').setAttribute('aria-pressed','false');
    // Restore the previously tested camera gesture path unchanged:
    // entering Build explicitly selects pan, without altering shop VM listeners.
    oneFingerMode='pan';showCameraMode();
    buildPreviousView={...view};
    buildMode=true;setCameraBuildBounds({minX:lotBounds.minX+1,maxX:lotBounds.maxX-1,
      minZ:lotBounds.minZ+1,maxZ:lotBounds.maxZ-1,maxDistance:100});
    // Show the eastern expansion area within the narrow portrait viewport.
    setView({...view,centerX:14.5,centerZ:0,distance:36,pitch:64});
    document.querySelector('.app-shell').dataset.buildMode='true';
    $('build-editor').hidden=false;
    $('build-toggle').setAttribute('aria-pressed','true');
    closeTour();closeMindPanel();closeInsightPanel();closeSocialContext();
    select(null);setViewOpen(false);renderQueuePanel(true);
    showBuildGroup('room');showBuildView(false);
    buildHistoryButtons();setBuildTool(buildTool);
    syncConstructionRender(true);renderPauseButton();
  };
  $('build-toggle').addEventListener('click',()=>{
    if(outdoorMode)exitOutdoor();
    buildMode?exitBuild():enterBuild();
  });
  $('build-exit').addEventListener('click',exitBuild);
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&buildMode){event.preventDefault();exitBuild();}
  },true);
  const buildWallAtScreen=point=>{
    const rect=canvas.getBoundingClientRect();
    let selected=null,best=45;
    for(const wall of constructionWallSegments(game.world.construction)){
      const shell=game.world.construction,side=wall.starterSide;
      const x=side==='west'?-4.97+starterShellOffset(shell,'west')
        :side==='east'?14.25+starterShellOffset(shell,'east')
        :wall.axis==='h'?(wall.i+.5)*.5:wall.i*.5;
      const z=side==='north'?-4.34+starterShellOffset(shell,'north')
        :side==='south'?4.34+starterShellOffset(shell,'south')
        :wall.axis==='v'?(wall.j+.5)*.5:wall.j*.5;
      // Screen rays hit walls above the floor. Accept taps near the base,
      // middle or top (including CUT mode) instead of only a thin 1.4m line.
      for(const height of [.12,.75,1.4,2.25]){
        const p=camera.camera.worldToScreen(new pc.Vec3(x,height,z));
        const dist=Math.hypot(p.x-(point.x-rect.left),p.y-(point.y-rect.top));
        if(dist<best){best=dist;selected=wall;}
      }
    }
    return selected;
  };
  const findBuildOpeningAt=target=>{
    if(!target)return null;
    const all=new Map(constructionWallSegments(game.world.construction)
      .map(w=>[w.id,w]));
    return game.world.construction.openings.find(opening=>opening.edgeIds.some(id=>{
      const edge=all.get(id);
      return id===target.id||(edge&&edge.axis===target.axis&&
        edge.i===target.i&&edge.j===target.j);
    }))||null;
  };
  const endBuildDrag=event=>{
    if(!buildDrag||buildDrag.pointerId!==event.pointerId)return false;
    const {from,to,wallEdge,hit}=buildDrag;
    buildDrag=null;
    const type=buildTool;
    if(type==='room-duplicate'||type==='room-relocate'){
      const point=hit||from;
      if(!selectedBuildRoom){
        const selected=constructionRoomSelection(game.world.construction,point,
          {allowStarter:type==='room-duplicate'});
        if(!selected.ok){
          buildFeedback(buildingReason[selected.reason]||selected.reason,true);
        }else{
          selectedBuildRoom={x:point.x,z:point.z};selectedBuildRoomInfo=selected.room;
          const room=selected.room;
          $('build-room-label').textContent='Комната '+(room.width*.5).toFixed(1)+
            ' × '+(room.height*.5).toFixed(1)+' м · '+(room.cells.length*.25).toFixed(1)+' м²';
          buildGhost.setPosition((room.i0+room.i1)*.25,.084,(room.j0+room.j1)*.25);
          buildGhost.setLocalScale(room.width*.5,.09,room.height*.5);
          buildGhost.enabled=true;
          buildFeedback('Комната выделена · коснись нового места на участке');
        }
      }else{
        const cmd={type,source:selectedBuildRoom,at:point,rotation:buildRoomRotation};
        if(stageBuild(cmd)){
          const room=selectedBuildRoomInfo;
          const rw=buildRoomRotation%180===0?room.width:room.height;
          const rh=buildRoomRotation%180===0?room.height:room.width;
          const i=Math.round(point.x*2)-Math.floor(rw/2);
          const j=Math.round(point.z*2)-Math.floor(rh/2);
          buildGhost.setPosition((i+rw/2)*.5,.084,(j+rh/2)*.5);
          buildGhost.setLocalScale(rw*.5,.09,rh*.5);
          buildGhost.enabled=true;
        }
      }
    }else if(['door','window','arch','erase-wall','room-join','remove-opening','change-opening'].includes(type)){
      const target=buildWallAtScreen(gesturePoint(event))||
        nearestConstructionEdge(game.world.construction,to,.75);
      if(type==='change-opening'){
        selectedBuildOpening=findBuildOpeningAt(target);
        if(selectedBuildOpening){
          selectedBuildOpening={...selectedBuildOpening,
            styleId:constructionOpeningStyle(selectedBuildOpening)};
          buildFeedback('Проём выбран · нажми нужный вариант в палитре');
        }else buildFeedback('Нажми на существующую дверь, окно или арку',true);
        refreshBuildOpenings();
      }else if(type==='remove-opening'){
        const opening=findBuildOpeningAt(target);
        stageBuild({type:'remove-opening',id:opening?.id});
      }else stageBuild({type,edgeId:target?.id,at:to,
        ...(openingChoice[type]?{styleId:openingChoice[type]}:{})});
    }else if(type==='porch-add'||type==='porch-remove'){
      const target=buildWallAtScreen(gesturePoint(event))||
        nearestConstructionEdge(game.world.construction,to,.75);
      const found=findBuildOpeningAt(target);
      if(type==='porch-add'){
        stageBuild({type:'porch-add',openingId:found?.id,
          depthSections:porchDepth,materialId:porchMaterial});
      }else{
        const existing=game.world.construction.porches?.find(p=>p.openingId===found?.id);
        stageBuild({type:'porch-remove',id:existing?.id});
      }
    }else if(type==='paint-facade'){
      const target=wallEdge||buildWallAtScreen(gesturePoint(event));
      stageBuild({type:'paint-facade',edgeId:target?.id,
        scope:'segment',materialId:finishFacade});
    }else if(type==='roof-remove'){
      stageBuild({type:'roof-remove',at:hit||from});
    }else if(type==='roof-edit'){
      selectedBuildRoof=[...(game.world.construction.roofModules||[])].reverse()
        .find(roof=>roofContains(roof,hit||from))||null;
      if(selectedBuildRoof){
        Object.assign(roofChoice,{styleId:selectedBuildRoof.styleId,
          materialId:selectedBuildRoof.materialId,pitch:selectedBuildRoof.pitch,
          eaves:selectedBuildRoof.eaves});
        buildFeedback('Секция крыши выбрана · изменяй параметры');
      }else buildFeedback('Секция не найдена: выбери крышу над полом',true);
      refreshBuildRoofs();
    }else if(type==='roof-add'){
      stageBuild(buildCommand(from,to));
    }else if(type==='move-wall'){
      const target=wallEdge||buildWallAtScreen(gesturePoint(event));
      if(target)selectBuildWall(target);
      const dI=target?.axis==='v'?Math.round((to.x-from.x)*2):0;
      const dJ=target?.axis==='h'?Math.round((to.z-from.z)*2):0;
      if(dI||dJ)stageBuild({type:'move-wall',edgeId:target?.id,deltaI:dI,deltaJ:dJ});
    }else if(type==='paint-floor'||type==='paint-room'){
      stageBuild({type:'paint-floor',at:hit||from,materialId:finishFloor,
        scope:type==='paint-room'?'room':'tile'});
    }else if(type==='paint-ceiling-room'||type==='paint-ceiling-tile'){
      stageBuild({type:'paint-ceiling',at:hit||from,materialId:finishCeiling,
        scope:type==='paint-ceiling-room'?'room':'tile'});
    }else if(type==='paint-wall'){
      const target=wallEdge||buildWallAtScreen(gesturePoint(event));
      stageBuild({type:'paint-wall',edgeId:target?.id,materialId:finishWall,
        side:finishSide,scope:'run'});
    }else if(type==='sample-finish'){
      const target=wallEdge||buildWallAtScreen(gesturePoint(event));
      const materialKey=target?.starterSide?'starter:'+target.starterSide:target?.id;
      const value=materialKey&&game.world.construction.materials?.wall?.[materialKey]?.b;
      if(value){
        finishWall=value;setBuildTool('paint-wall');
        buildFeedback('Пипетка взяла покрытие стены · коснись другой стены');
      }else{
        const point=hit||from,key=Math.floor(point.x*2)+','+Math.floor(point.z*2);
        finishFloor=game.world.construction.materials?.floor?.[key]||'floor.default';
        setBuildTool('paint-floor');
        buildFeedback('Пипетка взяла покрытие пола · коснись другого участка');
      }
    }else if(type!=='camera'){
      stageBuild(buildCommand(from,to));
    }
    if(!pendingBuild)buildGhost.enabled=false;
    return true;
  };

  $('furnish-toggle').addEventListener('click',()=>{
    if(outdoorMode)exitOutdoor();
    if(buildMode)exitBuild();
    furnishMode?exitFurniture():enterFurniture();
  });
  $('furnish-exit').addEventListener('click',exitFurniture);
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&furnishMode){event.preventDefault();exitFurniture();}
  },true);
  const furnitureRay=(pos)=>{
    const rect=canvas.getBoundingClientRect();
    const x=pos.x-rect.left,y=pos.y-rect.top;
    return {near:camera.camera.screenToWorld(x,y,camera.camera.nearClip),
      far:camera.camera.screenToWorld(x,y,camera.camera.farClip)};
  };
  const editorFloorAt=pos=>{
    const {near,far}=furnitureRay(pos);
    return furnitureFloorPoint(near,far);
  };
  const floorDraft=(raw,grid,source=null)=>{
    const item=source||(ownedPlacement?editorItem(ownedPlacement.instanceId):
      {prefabId:shopSelected,itemDefinitionId:shopSelectedItemId});
    return projectFurniturePose(game.world,item,raw,grid,editDrag?.pose||ownedPlacement?.pose||shopPose);
  };
  const supportDraftAt=(pos,yaw,fallback,source=null,raw=null)=>{
    const item=source||(ownedPlacement?editorItem(ownedPlacement.instanceId):
      {prefabId:shopSelected,itemDefinitionId:shopSelectedItemId});
    const {near,far}=furnitureRay(pos);
    return supportPlacementAtRay(game.world.furniture,item,near,far,yaw,item?.instanceId)||
      floorDraft(raw||editorFloorAt(pos),fallback,item);
  };
  // Use the camera's own visible focus instead of a nullable screen ray.
  // A ray missing the floor used to disable the 3D preview after Buy on Safari.
  const moveShopPreviewToCamera=(force=false)=>{
    if(!furnishMode||!shopOpen||!shopPlacing)return;
    const now=performance.now();
    if(!force&&now-lastShopCameraPreviewAt<100)return;
    lastShopCameraPreviewAt=now;
    const candidate=cameraPlacementPose(view,shopPose,'lot');
    const projected=floorDraft({x:view.centerX,z:view.centerZ},candidate);
    if(shopPose&&shopPose.x===projected.x&&shopPose.z===projected.z)return;
    shopPose=projected;shopManualPose=false;renderMarket();
  };
  const editorFurnitureAt=pos=>{
    const {near,far}=furnitureRay(pos);
    const supported=furnitureSupportModel.resolve(game.world.furniture);
    const boxes=game.world.furniture.instances.filter(item=>item.location==='home')
      .map(item=>{
        const rect=instanceRect(item,placeableObstacle(item)||FURNITURE_CATALOG[item.prefabId].footprint);
        const height={armchair:1.85,chair:1.65,diningtable:.95,floorlamp:2.1,
          rug:.09,dresser:1.17,mirror:2.17,sculpture:1.95,wardrobe:2.62,
          table:.63,nightstand:1.49,tv:2.0,plant:1.87,
          bed:1.40,counter:2.50,fridge:2.2,sofa:1.3,shower:2.75,toilet:1.45,easel:2.02,
        bookcase:2.05,music:1.2}[item.prefabId]||2;
        const boxes=item.support&&supported.ok?supported.volumes.get(item.instanceId):null;
        return {kind:'object',id:item.instanceId,bounds:{
          min:{x:rect.minX,y:boxes?.length?Math.min(...boxes.map(b=>b.min[1])):0,z:rect.minZ},
          max:{x:rect.maxX,y:boxes?.length?Math.max(...boxes.map(b=>b.max[1])):height,z:rect.maxZ}
        }};
      });
    return pickWorldRayTarget(near,far,boxes)?.id||null;
  };
  // A furniture ray hit only arms a deliberate hold; the camera owns all
  // pointer movements until a stationary, single-pointer 500ms hold fires.
  const holdGesture=createFurnitureHoldGesture();
  let furnitureHoldTimer=null;
  const cancelPendingGrab=()=>{
    if(furnitureHoldTimer!==null){
      clearTimeout(furnitureHoldTimer);
      furnitureHoldTimer=null;
    }
    holdGesture.cancel();
  };
  const cancelEditorDrag=()=>{
    if(!editDrag)return;
    editDrag=null;canvas.dataset.furnitureGrab='false';
    updateDecorNodes();renderFurnitureSelection();
  };
  const startEditorDrag=event=>{
    if(!furnishMode||editDrag)return false;
    const id=event.grabInstanceId;
    const item=editorItem(id);
    if(!canMoveFurniture(item))return false;
    const floor=editorFloorAt(gesturePoint(event));
    if(!floor)return false;
    chooseFurniture(id);
    if(!beginOwnedPlacement('move',id))return false;
    editDrag={pointerId:event.pointerId,instanceId:id,
      lastPoint:gesturePoint(event),
      offsetX:item.x-floor.x,offsetZ:item.z-floor.z,
      pose:{x:item.x,z:item.z,yaw:item.yaw},lastCheck:0,valid:true};
    canvas.dataset.furnitureGrab='true';
    showGhost(id);
    editorFeedback('Предмет захвачен · веди пальцем, чтобы переместить');
    return true;
  };
  const moveEditorDrag=event=>{
    if(!editDrag||editDrag.pointerId!==event.pointerId)return false;
    editDrag.lastPoint=gesturePoint(event);
    const pt=editorFloorAt(gesturePoint(event));
    if(!pt)return true;
    const pose=supportDraftAt(gesturePoint(event),editDrag.pose.yaw,{x:snapFurnitureCoordinate(pt.x+editDrag.offsetX),
      z:snapFurnitureCoordinate(pt.z+editDrag.offsetZ),yaw:editDrag.pose.yaw},editorItem(editDrag.instanceId),
      {x:pt.x+editDrag.offsetX,z:pt.z+editDrag.offsetZ});
    if(pose.x===editDrag.pose.x&&pose.z===editDrag.pose.z)return true;
    editDrag.pose=pose;
    if(ownedPlacement?.instanceId===editDrag.instanceId)ownedPlacement.pose=pose;
    // Full A* validation is expensive on iPhone: only compute when the
    // snapped cell changes and not more than ten checks per second.
    if(performance.now()-editDrag.lastCheck<95){
      renderOwnedPlacement();
      return true;
    }
    editDrag.lastCheck=performance.now();
    const candidate=ownedQuote();
    editDrag.valid=candidate.ok;
    renderOwnedPlacement();
    editorFeedback(candidate.ok?'Отпусти, чтобы поставить предмет сюда':
      editorMessage(candidate.reason),!candidate.ok);
    return true;
  };
  const endEditorDrag=event=>{
    if(!editDrag||editDrag.pointerId!==event.pointerId)return false;
    editDrag=null;holdGesture.end(gesturePoint(event));
    canvas.dataset.furnitureGrab='false';
    // Releasing the touch NEVER mutates a save. Confirmation is explicit.
    renderOwnedPlacement();return true;
  };
  const armFurnitureHold=(event,now)=>{
    if(!furnishMode||shopOpen||warehouseOpen||ownedPlacement||cameraGesture.count()!==1)return;
    const point=gesturePoint(event);
    const instanceId=editorFurnitureAt(point);
    const item=editorItem(instanceId);
    if(!canMoveFurniture(item)||!editorFloorAt(point))return;
    if(!holdGesture.begin(point,instanceId,now))return;
    furnitureHoldTimer=setTimeout(()=>{
      furnitureHoldTimer=null;
      if(!furnishMode||dialogueNeedsDecision(game)||cameraGesture.count()!==1){
        holdGesture.cancel();return;
      }
      const held=holdGesture.activate(performance.now());
      if(!held)return;
      // The camera has processed no drag while this finger stayed still.
      // Once picked up it must not receive a late click on pointerup.
      cameraGesture.clear();
      const grabEvent={pointerId:held.pointerId,clientX:held.x,
        clientY:held.y,grabInstanceId:held.instanceId};
      if(!startEditorDrag(grabEvent))holdGesture.cancel();
    },FURNITURE_HOLD_MS);
  };
  // LOT-B2: touch-first surface and feature editing with one shared timeline; with a session-local reversible
  // financial timeline. The saved authoritative root stays game, never a UI VM.
  let outdoorTool='paint',outdoorDrag=null,outdoorPending=null;
  let outdoorCategory='ground',outdoorPose=null,outdoorYaw=0;
  // Pool history holds geometry/fixtures only. Never restore an old wallet,
  // pay receipt, garden, or construction snapshot through pool undo.
  let poolHistory=[],poolHistoryIndex=0;
  const poolMode=()=>outdoorCategory==='pool';
  const poolTool=()=>$('pool-tool').value;
  const poolFixtureOperation=()=>$('pool-fixture-operation').value;
  const poolFixtureOwned=()=>$('pool-fixture-owned').value;
  const selectedPoolFixture=()=>(game.world.outdoors.poolFixtures||[])
    .find(f=>f.fixtureId===poolFixtureOwned());
  const pendingPoolFixture=()=>outdoorPending?.outdoors?.poolFixtures?.find(f=>
    f.edgeCell===outdoorPending.intent?.edgeCell&&f.side===outdoorPending.intent?.side);
  const syncPoolOwned=()=>{
    const chosen=poolFixtureOwned();
    const options=(game.world.outdoors?.poolFixtures||[]).map(f=>{
      const o=document.createElement('option');o.value=f.fixtureId;
      o.textContent=({ladder:'Лестница',steps:'Ступени',board:'Трамплин'}[f.kind]||f.kind)+
        ' · '+f.fixtureId;
      return o;
    });
    $('pool-fixture-owned').replaceChildren(...options);
    if(options.some(o=>o.value===chosen))$('pool-fixture-owned').value=chosen;
  };
  const outdoorFeatureItems=OUTDOOR_PRODUCTS;
  const activeOutdoorItems=()=>outdoorFeatureItems.filter(item=>
    outdoorCategory==='garden'?item.category==='garden':
    outdoorCategory==='objects'?['furniture','light'].includes(item.category):
      ['tree','shrub','flower','fence'].includes(item.category));
  const syncOutdoorFeatureCatalog=()=>{
    const selected=$('outdoor-feature-kind').value;
    const list=activeOutdoorItems().map(item=>{
      const opt=document.createElement('option');opt.value=item.itemId;
      opt.textContent=item.name+' · '+item.price+' кр.';
      return opt;
    });
    $('outdoor-feature-kind').replaceChildren(...list);
    if(list.some(o=>o.value===selected))$('outdoor-feature-kind').value=selected;
  };
  const syncOutdoorOwned=()=>{
    const selected=$('outdoor-feature-owned').value;
    const permitted=new Set(activeOutdoorItems().map(p=>p.itemId));
    const list=game.world.outdoors.features.filter(i=>permitted.has(i.itemId));
    const options=list.map(item=>{
      const opt=document.createElement('option');opt.value=item.instanceId;
      opt.textContent=OUTDOOR_CATALOG[item.itemId].name+' · №'+item.instanceId.slice(4);
      return opt;
    });
    $('outdoor-feature-owned').replaceChildren(...options);
    if(list.some(i=>i.instanceId===selected))$('outdoor-feature-owned').value=selected;
  };
  let outdoorTimeline=[],outdoorHistoryIndex=0;
  const outdoorSnapshot=()=>({
    outdoors:JSON.parse(JSON.stringify(game.world.outdoors)),
    credits:game.shop.credits
  });
  const outdoorReason={
    'outside-lot':'Выбери землю внутри участка',
    'unchanged':'Выбранные клетки уже имеют это покрытие или защищены домом',
    'ground-limit':'Слишком большая площадь: уменьши выделение',
    'insufficient-credits':'Не хватает кредитов на выбранное покрытие',
    'unknown-ground':'Неизвестный материал',
    'invalid-state':'Данные участка недоступны',
    'stale-preview':'Участок изменился: выбери клетки снова',
    'revision-limit':'Достигнут предел операций',
    'unavailable-item':'Этот предмет появится в следующем этапе',
    'unknown-item':'Неизвестное растение или ограждение',
    'missing-instance':'Этот объект уже удалён или недоступен',
    'feature-limit':'Достигнут предел в 96 уличных объектов',
    'id-limit':'Достигнут предел номеров объектов',
    'blocked-or-outside':'Требуется свободная земля во дворе, внутри границ участка',
    'overlap-outdoor':'Здесь уже стоит растение или ограждение',
    'overlap-furniture':'Место занято домашней мебелью',
    'resident-blocked':'Нельзя ставить препятствие прямо на жителя',
    'would-block-route':'Нельзя перекрывать проход к дому, выходу или нужным предметам',
    'invalid-pose':'Выбери допустимое место и поворот',
    'wallet-limit':'Баланс семьи достиг предела',
    'reserved-bench':'Сначала закончи отдых или удали заказ из очереди',
    'unreachable-bench':'Нельзя сесть: оставь подход и путь для обоих жителей',
    'light-limit':'На участке уже установлено восемь фонарей',
    'garden-limit':'Для мобильного участка допускается не больше восьми грядок',
    'reserved-garden':'Сначала закончи садовое действие или удали его из очереди',
    'unreachable-garden':'Оставь доступный подход к грядке для обоих жителей',
    'pool-limit':'Допустимо до 512 водных клеток на участке',
    'pool-component-limit':'Можно строить не более четырёх отдельных чаш',
    'invalid-cells':'Неверное выделение клеток воды',
    'duplicate-cells':'Повторяющиеся клетки в выделении',
    'no-water-edge':'Сначала построй чашу и выбери её наружный бортик',
    'unsafe-rim-or-landing':'Нужен свободный наружный бортик; для трамплина — 2×2 м воды',
    'invalid-fixture-anchor':'Сначала перемести оборудование: оно потеряет опору',
    'unwalkable-dry-approach':'Нужен свободный сухой подход',
    'unreachable-exit':'Нужен доступный путь от жителей до бортика',
    'reserved-pool':'Сначала заверши действие или очисти очередь бассейна',
    'invalid-topology-or-fixture':'Бассейн пересекается с объектом или теряет безопасный выход',
    'would-block-route':'Бассейн перекроет существующий путь',
    'fixture-limit':'Достигнут лимит оборудования',
    'missing-fixture':'Оборудование уже удалено',
    'occupied-fixture-edge':'Этот бортик уже занят оборудованием',
    'save-failed':'Не удалось сохранить; покупка отменена и деньги не списаны',
    'invalid-history':'Невозможно безопасно отменить этот шаг'
  };
  const outdoorFeedback=(message,invalid=false)=>{
    $('outdoor-preview-text').textContent=message;
    $('outdoor-preview-text').dataset.invalid=String(invalid);
  };
  const updateOutdoorPanel=()=>{
    outdoorCategory=$('outdoor-category').value;
    $('outdoor-balance').textContent='Баланс семьи: '+game.shop.credits+' кр.';
    $('outdoor-apply').disabled=!outdoorPending?.ok;
    $('outdoor-undo').disabled=poolMode()?poolHistoryIndex===0:outdoorHistoryIndex===0;
    $('outdoor-redo').disabled=poolMode()
      ?poolHistoryIndex>=poolHistory.length-1
      :outdoorHistoryIndex>=outdoorTimeline.length-1;
    $('outdoor-tool-paint').setAttribute('aria-pressed',String(outdoorTool==='paint'));
    $('outdoor-tool-camera').setAttribute('aria-pressed',String(outdoorTool==='camera'));
    for(const button of document.querySelectorAll('[data-outdoor-palette]'))
      button.setAttribute('aria-pressed',String(button.dataset.outdoorPalette===outdoorCategory));
    $('outdoor-selection-summary').textContent=describeOutdoorSelection({
      category:outdoorCategory,groundKind:$('outdoor-ground-kind').value,
      itemId:$('outdoor-feature-operation').value==='place'
        ?$('outdoor-feature-kind').value
        :game.world.outdoors.features.find(i=>
          i.instanceId===$('outdoor-feature-owned').value)?.itemId,
      operation:$('outdoor-feature-operation').value,proposal:outdoorPending,
      poolTool:poolTool(),poolOperation:poolFixtureOperation()
    });
    document.querySelector('.outdoor-surface-choice[for="outdoor-ground-kind"]').hidden=outdoorCategory!=='ground';
    $('pool-controls').hidden=!poolMode();
    $('pool-fixture-controls').hidden=!poolMode()||
      ['paint','erase'].includes(poolTool());
    $('pool-fixture-rotate').disabled=poolFixtureOperation()==='fixture-remove'||
      !(pendingPoolFixture()||(poolFixtureOperation()==='fixture-move'&&selectedPoolFixture()));
    $('pool-fixture-owned-label').hidden=!poolMode()||
      poolFixtureOperation()==='fixture-add';
    $('outdoor-feature-controls').hidden=outdoorCategory==='ground'||poolMode();
    $('outdoor-feature-kind-label').hidden=outdoorCategory==='ground'||
      $('outdoor-feature-operation').value!=='place';
    $('outdoor-feature-owned-label').hidden=outdoorCategory==='ground'||
      $('outdoor-feature-operation').value==='place';
    $('outdoor-feature-rotate').disabled=outdoorCategory==='ground'||
      $('outdoor-feature-operation').value==='sell';
    $('outdoor-feature-angle').textContent='Поворот: '+outdoorYaw+'° '+
      ({0:'↑',90:'→',180:'↓',270:'←'}[outdoorYaw]||'↑');
    $('outdoor-feature-rotate').setAttribute('aria-label',
      'Повернуть садовый предмет на 90 градусов · сейчас '+outdoorYaw+' градусов');
    $('outdoor-apply').textContent=poolMode()
      ?!outdoorPending?.ok?'✓ Подтвердить изменение'
        :outdoorPending.cost<0?'✓ Продать · +'+(-outdoorPending.cost)+' кр.'
          :'✓ Подтвердить · '+outdoorPending.cost+' кр.'
      :outdoorPending?.operation==='sell'
      ?'✓ Продать · +'+(-outdoorPending.cost)+' кр.'
      :outdoorPending?.operation==='move'?'✓ Переместить бесплатно'
      :'✓ Купить и применить';
  };
  const clearOutdoorPending=(quiet=false)=>{
    poolVisual.previewFixture();
    clearOutdoorFeaturePreview();
    outdoorDrag=null;outdoorPending=null;outdoorPaintGhost.enabled=false;poolOutline.enabled=false;outdoorPose=null;
    if(!quiet)outdoorFeedback(poolMode()
      ?'Вода: коснись и протяни прямоугольник. Оборудование: коснись бортика.'
      :outdoorCategory==='ground'
        ?'Протяни пальцем прямоугольник по свободной земле'
        :'Выбери предмет и коснись свободной земли. Поворот — отдельной кнопкой.');
    updateOutdoorPanel();
  };
  const outdoorSurfaceAtScreen=point=>{
    const {near,far}=furnitureRay(point);
    return lotRaySurface(near,far,game.world);
  };
  const paintGhostFrom=(from,to)=>{
    const a=outdoorCellAt(from?.x,from?.z),b=outdoorCellAt(to?.x,to?.z);
    poolOutline.enabled=false;
    if(a===null||b===null){outdoorPaintGhost.enabled=false;return;}
    const i0=Math.min(a%OUTDOOR_GRID_WIDTH,b%OUTDOOR_GRID_WIDTH);
    const i1=Math.max(a%OUTDOOR_GRID_WIDTH,b%OUTDOOR_GRID_WIDTH);
    const j0=Math.min(Math.floor(a/OUTDOOR_GRID_WIDTH),Math.floor(b/OUTDOOR_GRID_WIDTH));
    const j1=Math.max(Math.floor(a/OUTDOOR_GRID_WIDTH),Math.floor(b/OUTDOOR_GRID_WIDTH));
    const x=-9+(i0+i1+1)*.25,z=-12+(j0+j1+1)*.25;
    const w=(i1-i0+1)*.5,d=(j1-j0+1)*.5;
    const marks=poolMode()?poolMarks[poolTool()]:null;
    outdoorPaintGhost.render.material=marks?.fill||outdoorPaintMaterial;
    outdoorPaintGhost.setPosition(x,marks?-.465:-.506,z);
    outdoorPaintGhost.setLocalScale(w,.025,d);
    outdoorPaintGhost.enabled=true;
    if(marks){
      const t=.12;
      const strips=[
        [x,-.425,z-d/2+t/2,w,.025,t],
        [x,-.425,z+d/2-t/2,w,.025,t],
        [x-w/2+t/2,-.425,z,t,.025,d-2*t],
        [x+w/2-t/2,-.425,z,t,.025,d-2*t]
      ];
      poolEdges.forEach((edge,i)=>{
        const [ex,ey,ez,sx,sy,sz]=strips[i];
        edge.setPosition(ex,ey,ez);edge.setLocalScale(sx,sy,sz);
        edge.render.material=marks.edge;
      });
      poolOutline.enabled=true;
    }
  };
  const previewOutdoorSelection=(from,to,kind)=>{
    const p=previewOutdoorPaint(game,{from,to,kind});
    outdoorPending=p.ok?{...p,from,to,kind}:null;
    if(p.ok)outdoorFeedback('Выбрано '+p.changedCells+
      ' клеток · стоимость '+p.cost+' кр. · нажми «Купить и применить»');
    else outdoorFeedback(outdoorReason[p.reason]||'Нельзя изменить этот участок',true);
    updateOutdoorPanel();return p;
  };
  const poolAt=(a,b)=>{
    const start=outdoorCellAt(a?.x,a?.z),finish=outdoorCellAt(b?.x,b?.z);
    if(start===null||finish===null)return [];
    const width=OUTDOOR_GRID_WIDTH,x0=Math.min(start%width,finish%width),
      x1=Math.max(start%width,finish%width),
      z0=Math.min(Math.floor(start/width),Math.floor(finish/width)),
      z1=Math.max(Math.floor(start/width),Math.floor(finish/width));
    const cells=[];
    for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++)cells.push(z*width+x);
    return cells;
  };
  const poolPreview=(proposal,description)=>{
    outdoorPending=proposal.ok?{...proposal,pool:true}:null;
    poolVisual.previewFixture(pendingPoolFixture());
    if(proposal.ok)outdoorFeedback(description+' · площадь '+
      proposal.areaSquareMetres+' м² · чаш '+proposal.basins+
      ' · '+(proposal.cost<0?'возврат '+(-proposal.cost):'стоимость '+proposal.cost)+
      ' кр. · подтверди');
    else outdoorFeedback(outdoorReason[proposal.reason]||proposal.reason,true);
    updateOutdoorPanel();
  };
  const previewPoolTilesOn=(a,b)=>{
    const cells=poolAt(a,b);
    const operation=poolTool()==='erase'?'erase':'paint';
    const proposal=previewPoolTiles(game,{operation,cells});
    poolPreview(proposal,operation==='erase'?'Убрать воду':'Добавить воду');
  };
  const nearestPoolEdge=point=>{
    const all=(game.world.outdoors?.pools||[]).flatMap(p=>
      poolBoundaryEdges(p.cells).map(edge=>({...edge,poolId:p.poolId})));
    const candidates=all.map(e=>{
      const b=poolCellBounds(e.cell);
      if(!b)return null;
      const x=e.side==='west'?b.minX:e.side==='east'?b.maxX:(b.minX+b.maxX)/2;
      const z=e.side==='north'?b.minZ:e.side==='south'?b.maxZ:(b.minZ+b.maxZ)/2;
      return {...e,distance:(point.x-x)**2+(point.z-z)**2};
    }).filter(Boolean).sort((a,b)=>a.distance-b.distance);
    return candidates[0]?.distance<=.8**2?candidates[0]:null;
  };
  const previewPoolFixtureOn=point=>{
    const operation=poolFixtureOperation(),kind=poolTool(),
      chosen=(game.world.outdoors?.poolFixtures||[]).find(f=>f.fixtureId===poolFixtureOwned());
    const edge=operation==='fixture-remove'?null:nearestPoolEdge(point);
    const proposal=operation==='fixture-remove'
      ?previewPoolFixture(game,{operation,fixtureId:chosen?.fixtureId})
      :previewPoolFixture(game,{operation,kind:operation==='fixture-move'?chosen?.kind:kind,
        edgeCell:edge?.cell,side:edge?.side,fixtureId:chosen?.fixtureId});
    poolPreview(proposal,operation==='fixture-remove'?'Продажа оборудования':
      operation==='fixture-move'?'Перемещение оборудования':
        'Установка оборудования '+(POOL_FIXTURE_PRICES[kind]||0)+' кр.');
  };
  const applyCommittedPool=(draft,{historyTarget=null}={})=>{
    if(!lotEditCurrent(outdoorLotEdit)){outdoorFeedback('Участок изменился. Открой редактор заново.',true);return false;}
    // Commit domain revalidates exact revision, wallet and canonical anchors,
    // THEN attempts ONE localStorage write before any in-memory mutation.
    const result=commitPoolPreviewPersisted(game,draft,next=>{
      if(!canWriteGameSave())return false;
      try{return writeGameCandidate(next).ok;}
      catch{return false;}
    });
    if(!result.ok){
      clearOutdoorPending(true);
      outdoorFeedback(outdoorReason[result.reason]||result.reason,true);return false;
    }
    game.world=result.root.world;game.shop=result.root.shop;
    game.financialHistory=result.root.financialHistory;
    if(historyTarget===null){
      poolHistory=poolHistory.slice(0,poolHistoryIndex+1);
      poolHistory.push(poolEditorSnapshot(game));poolHistoryIndex++;
      if(poolHistory.length>50){poolHistory.shift();poolHistoryIndex--;}
    }else poolHistoryIndex=historyTarget;
    // Old outdoor undo snapshots cannot overwrite newly committed water.
    outdoorTimeline=[outdoorSnapshot()];outdoorHistoryIndex=0;
    poolVisual.sync(game.world.outdoors);renderOutdoorGround();
    syncPoolOwned();updateFamilyBalance();
    for(const id of HOUSEHOLD_IDS)paths[id]={points:null,index:0,id:null};
    clearOutdoorPending(true);
    outdoorFeedback(result.cost<0
      ?'Принято: возвращено '+(-result.cost)+' кр. · сохранено'
      :'Принято: списано '+result.cost+' кр. · сохранено');
    updateOutdoorPanel();return true;
  };
  const outdoorSnap=n=>Math.round(n*4)/4;
  const showOutdoorFeatureGhost=(pose,valid=true)=>{
    poolOutline.enabled=false;
    if(!pose){clearOutdoorFeaturePreview();outdoorPaintGhost.enabled=false;return;}
    const operation=$('outdoor-feature-operation').value;
    const chosen=operation==='place'
      ?{itemId:$('outdoor-feature-kind').value,...pose}
      :game.world.outdoors.features.find(i=>i.instanceId===$('outdoor-feature-owned').value);
    if(!chosen){clearOutdoorFeaturePreview();outdoorPaintGhost.enabled=false;return;}
    const boxRect=outdoorFeatureRect({...chosen,...pose});
    if(!boxRect){clearOutdoorFeaturePreview();outdoorPaintGhost.enabled=false;return;}
    syncOutdoorFeaturePreview(chosen,pose,operation==='move');
    outdoorPaintGhost.setPosition((boxRect.minX+boxRect.maxX)/2,-.505,
      (boxRect.minZ+boxRect.maxZ)/2);
    outdoorPaintGhost.setLocalScale(boxRect.maxX-boxRect.minX,.045,
      boxRect.maxZ-boxRect.minZ);
    outdoorPaintGhost.render.material=valid?ghostValid:ghostInvalid;
    outdoorPaintGhost.enabled=true;
  };
  const previewOutdoorObject=(pose=null)=>{
    const operation=$('outdoor-feature-operation').value;
    const id=$('outdoor-feature-owned').value;
    const itemId=$('outdoor-feature-kind').value;
    const proposal=previewOutdoorFeatureEdit(game,{
      operation,itemId,instanceId:id,
      pose:operation==='sell'?null:pose
    });
    outdoorPending=proposal.ok?proposal:null;
    if(proposal.ok)outdoorFeedback(operation==='sell'
      ?'Продажа '+OUTDOOR_CATALOG[proposal.itemId].name+
        ' · возврат '+(-proposal.cost)+' кр. (70% от оплаченной цены)'
      :operation==='move'
        ?'Положение подходит · поворот '+outdoorYaw+'° · перенос бесплатный · подтверди'
        :'Место подходит · '+OUTDOOR_CATALOG[itemId].name+
          ' · поворот '+outdoorYaw+'° · стоимость '+proposal.cost+' кр. · подтверди');
    else outdoorFeedback(outdoorReason[proposal.reason]||'Нельзя разместить здесь объект',true);
    if(operation!=='sell')showOutdoorFeatureGhost(proposal.ok?proposal.pose:pose,proposal.ok);
    else clearOutdoorFeaturePreview();
    updateOutdoorPanel();return proposal;
  };
  const exitOutdoor=()=>{
    if(!outdoorMode)return;
    outdoorMode=false;outdoorLotEdit=null;clearOutdoorPending(true);outdoorTimeline=[];
    cameraGesture.clear();setCameraBuildBounds(CAMERA_LOT_BOUNDS);
    $('outdoor-editor').hidden=true;
    document.querySelector('.app-shell').dataset.outdoorMode='false';
    renderPauseButton();save(true);
  };
  const enterOutdoor=()=>{
    if(!residentAtHome(game,activeHudResident())){toast('Для редактора выбери жителя дома');return;}
    const lot=currentNativeLot();if(!lot){toast('Участок недоступен');return;}
    const lotBounds=lot.bounds;
    if(intimacyFrame(physicalSocialView(game)).active||dialogueNeedsDecision(game)||
      careerPhone.interviewNeedsDecision()){
      toast('Сначала закончи текущее взаимодействие');return;
    }
    if(buildMode)exitBuild();
    if(furnishMode)exitFurniture();
    outdoorLotEdit=captureNativeLotEdit(game,legacyOwnerTopology);
    if(!outdoorLotEdit)return;
    outdoorMode=true;outdoorTool='paint';outdoorCategory='ground';
    poolHistory=[poolEditorSnapshot(game)];poolHistoryIndex=0;syncPoolOwned();
    $('outdoor-category').value='ground';syncOutdoorFeatureCatalog();syncOutdoorOwned();
    setView({...view,centerX:7,centerZ:0,distance:43,pitch:60});
    setCameraBuildBounds({minX:lotBounds.minX+1,maxX:lotBounds.maxX-1,
      minZ:lotBounds.minZ+1,maxZ:lotBounds.maxZ-1,maxDistance:100});
    document.querySelector('.app-shell').dataset.outdoorMode='true';
    $('outdoor-editor').hidden=false;
    setHomeOpen(false);setViewOpen(false);
    closeTour();closeMindPanel();closeInsightPanel();closeSocialContext();
    select(null);cameraGesture.clear();
    outdoorTimeline=[outdoorSnapshot()];outdoorHistoryIndex=0;
    clearOutdoorPending();
    renderPauseButton();
  };
  $('home-outdoors').addEventListener('click',()=>enterOutdoor());
  $('outdoor-exit').addEventListener('click',exitOutdoor);
  for(const mode of ['paint','camera'])$('outdoor-tool-'+mode).addEventListener('click',()=>{
    if(!outdoorMode)return;
    outdoorTool=mode;cameraGesture.clear();clearOutdoorPending();
    outdoorFeedback(mode==='paint'
      ?'Протяни пальцем прямоугольник по свободной земле'
      :'Камера: свайп одним пальцем, масштаб и вращение двумя');
  });
  $('outdoor-ground-kind').addEventListener('change',()=>clearOutdoorPending());
  $('pool-tool').addEventListener('change',()=>{
    $('pool-fixture-operation').value='fixture-add';clearOutdoorPending();
  });
  $('pool-fixture-rotate').addEventListener('click',()=>{
    const fixture=pendingPoolFixture()||selectedPoolFixture();
    if(!fixture)return;
    const proposal=previewRotatedPoolFixture(game,fixture,poolFixtureOperation());
    if(proposal.ok)poolPreview(proposal,'Поворот к соседнему борту');
    else outdoorFeedback(outdoorReason[proposal.reason]||proposal.reason,true);
  });
  $('pool-fixture-operation').addEventListener('change',()=>{
    clearOutdoorPending();
    if(poolFixtureOperation()==='fixture-remove')previewPoolFixtureOn(null);
  });
  $('pool-fixture-owned').addEventListener('change',()=>{
    clearOutdoorPending();
    if(poolFixtureOperation()==='fixture-remove')previewPoolFixtureOn(null);
  });
  for(const item of OUTDOOR_PALETTE){
    const button=document.querySelector('[data-outdoor-palette="'+item.id+'"]');
    button.addEventListener('click',()=>{
      if(!outdoorMode||$('outdoor-category').value===item.id)return;
      $('outdoor-category').value=item.id;
      $('outdoor-category').dispatchEvent(new Event('change',{bubbles:true}));
    });
  }
  $('outdoor-category').addEventListener('change',()=>{
    outdoorCategory=$('outdoor-category').value;outdoorYaw=0;
    clearOutdoorPending();syncOutdoorFeatureCatalog();syncOutdoorOwned();syncPoolOwned();
  });
  $('outdoor-feature-kind').addEventListener('change',()=>{
    outdoorYaw=0;clearOutdoorPending();
  });
  $('outdoor-feature-owned').addEventListener('change',()=>{
    const item=game.world.outdoors.features.find(f=>
      f.instanceId===$('outdoor-feature-owned').value);
    outdoorYaw=item?.yaw||0;clearOutdoorPending();
    if($('outdoor-feature-operation').value==='sell')previewOutdoorObject();
  });
  $('outdoor-feature-operation').addEventListener('change',()=>{
    const item=game.world.outdoors.features.find(f=>
      f.instanceId===$('outdoor-feature-owned').value);
    outdoorYaw=item?.yaw||0;clearOutdoorPending();
    if($('outdoor-feature-operation').value==='sell')previewOutdoorObject();
  });
  $('outdoor-feature-rotate').addEventListener('click',()=>{
    outdoorYaw=(outdoorYaw+90)%360;
    const operation=$('outdoor-feature-operation').value;
    if(operation==='move'&&!outdoorPose){
      const item=game.world.outdoors.features.find(f=>
        f.instanceId===$('outdoor-feature-owned').value);
      if(item)outdoorPose={x:item.x,z:item.z,yaw:outdoorYaw};
    }else if(outdoorPose)outdoorPose={...outdoorPose,yaw:outdoorYaw};
    if(outdoorPose)previewOutdoorObject(outdoorPose);
    else outdoorFeedback('Поворот: '+outdoorYaw+'° · выбери землю для размещения, затем подтверди');
  });
  $('outdoor-cancel').addEventListener('click',()=>clearOutdoorPending());
  $('outdoor-apply').addEventListener('click',()=>{
    if(!outdoorMode||!outdoorPending?.ok)return;
    if(!lotEditCurrent(outdoorLotEdit)){outdoorFeedback('Участок изменился. Открой редактор заново.',true);return;}
    if(poolMode()){applyCommittedPool(outdoorPending);return;}
    const feature=Boolean(outdoorPending.operation);
    const p=feature?previewOutdoorFeatureEdit(game,{
      operation:outdoorPending.operation,itemId:outdoorPending.itemId,
      instanceId:outdoorPending.operation==='place'?undefined:outdoorPending.instanceId,
      pose:outdoorPending.pose
    }):previewOutdoorPaint(game,outdoorPending);
    if(!p.ok){clearOutdoorPending(true);outdoorFeedback(outdoorReason[p.reason]||p.reason,true);return;}
    const batch=parcel?.flowerBatch;
    const quote=batch&&feature&&p.operation==='place'&&p.itemId===batch.itemId?flowerBatchQuote(game,p.itemId):null;
    if(quote&&batch.requested-batch.placed>quote.max){
      clearOutdoorPending(true);outdoorFeedback('Недостаточно средств или лимита объектов',true);return;
    }
    const result=feature?commitOutdoorFeatureEdit(game,p):commitOutdoorPreview(game,p);
    if(!result.ok){clearOutdoorPending(true);outdoorFeedback(outdoorReason[result.reason]||result.reason,true);return;}
    // PF-13: persist each confirmed flower before publishing it to the live world.
    // A failed write leaves the preview, credits, IDs and ledger unchanged.
    if(quote){
      let persisted=false;
      try{persisted=canWriteGameSave()&&writeGameCandidate(result.root).ok;}catch{}
      if(!persisted){outdoorFeedback(outdoorReason['save-failed'],true);return;}
    }
    game.world.outdoors=result.root.world.outdoors;
    game.shop=result.root.shop;game.financialHistory=result.root.financialHistory;
    outdoorTimeline=outdoorTimeline.slice(0,outdoorHistoryIndex+1);
    outdoorTimeline.push(outdoorSnapshot());outdoorHistoryIndex++;
    poolHistory=[poolEditorSnapshot(game)];poolHistoryIndex=0;
    if(outdoorTimeline.length>50){outdoorTimeline.shift();outdoorHistoryIndex--;}
    renderOutdoorGround();renderOutdoorFeatures();syncOutdoorOwned();updateFamilyBalance();
    for(const id of HOUSEHOLD_IDS)paths[id]={points:null,index:0,id:null};
    if(!quote)save(true);clearOutdoorPending(true);
    outdoorFeedback(feature?(p.operation==='sell'
      ?'Объект продан · зачислено '+(-p.cost)+' кр.'
      :p.operation==='move'?'Объект перенесён бесплатно'
      :'Объект посажен/поставлен · списано '+p.cost+' кр.')
      :'Готово: '+p.changedCells+' клеток · списано '+p.cost+' кр.');
    updateOutdoorPanel();
  });
  // One explicit action confirmation for terrain AND every outdoor item.
  // Opening/closing the popup never changes a sim, their task or saved FIFO.
  let groundWalkOffer=null;
  const groundWalkPanel=$('ground-walk-menu');
  const closeGroundWalkMenu=()=>{
    groundWalkOffer=null;groundWalkPanel.hidden=true;
    $('ground-walk-info').hidden=true;
    $('ground-walk-wish').hidden=true;
    $('ground-walk-progress').hidden=true;
    $('ground-walk-more').replaceChildren();
    $('ground-walk-primary-reason').hidden=true;
    $('ground-walk-action').disabled=true;
  };
  const confirmWorldOffer=(offer,command)=>{
    closeGroundWalkMenu();
    if(!offer||!command)return;
    if(offer.residentId!==activeHudResident()){
      toast('Выбран другой житель — коснись цели ещё раз');return;
    }
    // A sold/replanted plant cannot acquire a stale queued action.
    if(offer.instanceId&&!game.world.outdoors?.features?.some(
      item=>item.instanceId===offer.instanceId))return;
    if(Number.isFinite(offer.plantedAt)&&
      gardenView(game.world.outdoors,offer.instanceId,game.minutes)?.plantedAt!==offer.plantedAt){
      toast('Грядка изменилась — выбери действие заново');return;
    }
    scheduleCommand(command,offer.residentId);
  };
  const offerWorldAction=(point,heading,label,command,instanceId=null,options={})=>{
    groundWalkOffer={residentId:activeHudResident(),command,instanceId,
      plantedAt:options.plantedAt};
    $('ground-walk-title').textContent=heading;
    $('ground-walk-action-label').textContent=label;
    $('ground-walk-recipient').textContent=offerForName(hudName());
    $('ground-walk-info').textContent=options.info||'';
    $('ground-walk-info').hidden=!options.info;
    $('ground-walk-wish').textContent=options.wish||'';
    $('ground-walk-wish').hidden=!options.wish;
    const progress=$('ground-walk-progress');
    progress.hidden=!Number.isFinite(options.progress);
    if(Number.isFinite(options.progress))progress.value=options.progress;
    const more=$('ground-walk-more');more.replaceChildren();
    groundWalkPanel.hidden=false;
    const renderedOffer=groundWalkOffer;
    for(const choice of options.choices||[]){
      const button=document.createElement('button');
      button.type='button';button.className='garden-choice';
      button.dataset.gardenAction=choice.actionId;
      button.disabled=!choice.available;
      const title=document.createElement('span');title.textContent=choice.label;
      const note=document.createElement('small');
      note.textContent=choice.available?'Добавить в очередь':choice.reason;
      const poolStop=choice.actionId==='cancel-swim';
      const poolIntent=poolStop?createPlayerPoolStopIntent(stopContext('ground')):null;
      if(poolStop){
        button.disabled=!poolIntent;
        note.textContent=poolIntent?'Запросить безопасный выход':'Выход уже запрошен или недоступен';
      }
      button.append(title,note);
      button.addEventListener('click',()=>{
        if(poolStop){
          if(!button.isConnected||groundWalkOffer!==renderedOffer)return;
          if(executePlayerPoolStop(poolIntent,'ground',button))closeGroundWalkMenu();
          else closeGroundWalkMenu();
          return;
        }
        confirmWorldOffer(groundWalkOffer,choice.command);
      });
      more.append(button);
    }
    groundWalkPanel.hidden=false;
    const frame=document.querySelector('.app-shell').getBoundingClientRect();
    const topInset=Math.max(70,Math.ceil(
      $('calendar-anchor-toggle').getBoundingClientRect().bottom-frame.top)+10);
    // HUD floats above bottom navigation (including at 320px / landscape).
    // Reserve the entire band from the actual HUD top to the shell bottom,
    // not just the card height, or the garden sheet clips the HUD.
    const dashboardTop=$('dashboard').getBoundingClientRect().top;
    const bottomInset=Math.max(0,Math.ceil(frame.bottom-dashboardTop))+12;
    const pos=contextualPlacement({anchorX:point.x-frame.left,
      anchorY:point.y-frame.top,viewportWidth:frame.width,viewportHeight:frame.height,
      panelWidth:groundWalkPanel.offsetWidth||290,
      panelHeight:groundWalkPanel.scrollHeight||240,
      topInset,bottomInset,edge:8});
    groundWalkPanel.style.left=pos.x+'px';
    groundWalkPanel.style.top=pos.y+'px';
    groundWalkPanel.style.maxHeight=pos.maxHeight+'px';
    $('ground-walk-action').disabled=options.primaryAvailable===false;
    const blocked=options.primaryAvailable===false&&Boolean(options.primaryReason);
    $('ground-walk-primary-reason').hidden=!blocked;
    $('ground-walk-primary-reason').textContent=blocked
      ?'Недоступно: '+options.primaryReason:'';
  };
  const openPoolActionMenu=(point,poolId,{fixtureId=null,kind=null}={})=>{
    const residentId=activeHudResident(),actionId=kind==='board'?'jump':'swim';
    const status=poolActionStatus(game,residentId,poolId,{actionId,fixtureId});
    const command={type:'pool',poolId,actionId,...(fixtureId?{fixtureId}:{})};
    const a=getActor(game,residentId)?.action;
    const swimming=a?.id==='swim'&&a.poolId===poolId;
    const choices=[];
    if(swimming)choices.push({actionId:'cancel-swim',
      label:'Прервать плавание · безопасный выход',available:true});
    const add=(mode,targetId)=>{
      const command={type:'pool',poolId,actionId:mode,...(targetId?{targetId}:{})};
      const state=poolActionStatus(game,residentId,poolId,command);
      const profile=POOL_ACTIVITIES[mode];
      choices.push({actionId:targetId?mode+'-'+targetId:mode,command,...state,
        label:profile.label+(targetId?' · '+residentDisplayName(game,targetId):'')+' · '+profile.minutes+' мин'});
    };
    if(kind!=='board'){
      for(const mode of ['train','float','rest'])add(mode);
      for(const [id] of poolHouseholdActors(game))if(id!==residentId)add('chat',id);
    }
    offerWorldAction(point,kind==='board'?'Трамплин бассейна':
      kind==='ladder'?'Лестница бассейна':
      kind==='steps'?'Ступени бассейна':'Бассейн · вода',
      actionId==='jump'?'Прыгнуть и поплавать':'🏊 Плавать',
      command,null,{
        primaryAvailable:status.available,
        primaryReason:status.reason,
        info:swimming?poolActivityLabel(a):status.info,
        choices
      });
  };
  const openGroundWalkMenu=(point,ground)=>{
    if(ground.kind==='pool-water'){
      const poolId=ground.poolId||
        (game.world.outdoors?.pools||[]).find(p=>
          p.cells.includes(outdoorCellAt(ground.x,ground.z)))?.poolId;
      openPoolActionMenu(point,poolId);
      return;
    }
    const id=activeHudResident(),actor=getActor(game,id);
    if(residentUnavailableForHome(game,id)){
      closeGroundWalkMenu();toast('Персонаж сейчас не на участке');return;
    }
    const requested={x:Math.round(ground.x*20)/20,z:Math.round(ground.z*20)/20};
    const valid=isWalkable(requested.x,requested.z,game.world)?requested:null;
    const nearest=valid||nearestWalkable(requested,game.world);
    if(!nearest||(!valid&&Math.hypot(nearest.x-requested.x,nearest.z-requested.z)>.35)){
      closeGroundWalkMenu();toast('Здесь нельзя пройти — выбери свободное место');return;
    }
    if(!currentNativeLot()?.localRoute(actor.position,nearest)){
      closeGroundWalkMenu();toast('Путь к этой точке недоступен');return;
    }
    offerWorldAction(point,'Действия на земле','↗ Идти сюда',
      {type:'move',x:nearest.x,z:nearest.z});
  };
  const openOutdoorActionMenu=(point,target)=>{
    const feature=game.world.outdoors?.features?.find(
      item=>item.instanceId===target.instanceId);
    const def=feature&&OUTDOOR_CATALOG[feature.itemId];
    const id=activeHudResident(),actor=getActor(game,id);
    if(!feature||!def)return;
    if(residentUnavailableForHome(game,id)){
      toast('Персонаж сейчас не на участке');return;
    }
    if(isGardenItem(feature.itemId)){
      const sheet=gardenActionSheet(game,id,feature.instanceId);
      if(!sheet||!sheet.actions.length)return;
      const first=sheet.actions[0];
      offerWorldAction(point,sheet.name,first.label,first.command,feature.instanceId,{
        info:sheet.info,progress:sheet.progress,wish:sheet.wish,
        plantedAt:sheet.plantedAt,primaryAvailable:first.available,
        primaryReason:first.reason,choices:sheet.actions.slice(1)
      });
      return;
    }
    if(feature.itemId==='garden.grill'){
      const level=currentSkillLevel(actor.skills,HOBBY_SKILLS,COOKING_SKILL_ID);
      const recipes=Object.values(GRILL_RECIPES).map(recipe=>{
        const available=canGrillRecipe(game.kitchen,recipe.id,level);
        const reason=level<recipe.minLevel?'Нужна кулинария '+recipe.minLevel:
          'Нужны продукты или место в холодильнике';
        return {actionId:recipe.id,label:'🔥 '+recipe.label+' · '+recipe.portions+' порц.',
          available,reason,command:{type:'grill',instanceId:feature.instanceId,
            recipeId:recipe.id}};
      });
      const first=recipes.find(recipe=>recipe.available)||recipes[0];
      offerWorldAction(point,def.name,first.label,first.command,feature.instanceId,{
        info:'Кулинария '+level+' · Мясо '+(game.kitchen?.pantry?.meat||0)+
          ' · Курица '+(game.kitchen?.pantry?.chicken||0)+
          ' · Овощи '+(game.kitchen?.pantry?.vegetables||0)+
          ' · покупай продукты в холодильнике',
        primaryAvailable:first.available,primaryReason:first.reason,
        choices:recipes.filter(recipe=>recipe!==first)
      });
      return;
    }
    if(feature.itemId==='garden.bench'){
      // Revalidation of availability and route happens again on confirmation.
      offerWorldAction(point,def.name,'🪑 Отдохнуть',
        {type:'outdoor',instanceId:feature.instanceId},feature.instanceId);
      return;
    }
    const rect=outdoorFeatureRect(feature),margin=.55;
    const candidates=[
      {x:feature.x,z:rect.minZ-margin},
      {x:feature.x,z:rect.maxZ+margin},
      {x:rect.minX-margin,z:feature.z},
      {x:rect.maxX+margin,z:feature.z}
    ].sort((a,b)=>Math.hypot(a.x-actor.position.x,a.z-actor.position.z)-
      Math.hypot(b.x-actor.position.x,b.z-actor.position.z));
    const spot=candidates.find(p=>isWalkable(p.x,p.z,game.world)&&
      findPath(actor.position,p,game.world));
    if(!spot){toast('К предмету сейчас нельзя подойти');return;}
    offerWorldAction(point,def.name,'↗ Подойти',
      {type:'move',x:spot.x,z:spot.z},feature.instanceId);
  };
  $('ground-walk-action').addEventListener('click',()=>
    confirmWorldOffer(groundWalkOffer,groundWalkOffer?.command));
  // Do not dismiss a ground context on pointerdown: the user may pan,
  // pinch, long-hold or cancel. endPointer dismisses only a completed tap.
  $('ground-walk-close').addEventListener('click',closeGroundWalkMenu);
  // Click follows a confirmed tap; swipes, pinches and long holds do not click.
  document.addEventListener('click',event=>{
    if(dialogueNeedsDecision(game)||careerPhone.interviewNeedsDecision()||
      shiftSummary.isOpen()||furnishMode||buildMode||outdoorMode)return;
    if(event.target?.closest?.(
      '#game-canvas, #action-sheet, #social-context, #social-menu-panel, '+
      '#shared-panel, #branch-panel, #conversation-panel, '+
      '#ground-walk-menu, #hotspots'))return;
    if(selected!==null||socialContextVisible||!groundWalkPanel.hidden){
      closeGroundWalkMenu();closeSocialContext();select(null);
    }
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!groundWalkPanel.hidden){
      event.preventDefault();closeGroundWalkMenu();
    }
  });
  const navigateOutdoorHistory=direction=>{
    if(!outdoorMode)return;
    if(!lotEditCurrent(outdoorLotEdit)){outdoorFeedback('Участок изменился. Открой редактор заново.',true);return;}
    if(poolMode()){
      const target=poolHistoryIndex+direction;
      if(target<0||target>=poolHistory.length)return;
      const draft=previewPoolHistory(game,poolHistory[target]);
      if(!draft.ok){
        outdoorFeedback(outdoorReason[draft.reason]||draft.reason,true);return;
      }
      applyCommittedPool(draft,{historyTarget:target});return;
    }
    if(!outdoorTimeline.length)return;
    const target=outdoorHistoryIndex+direction;
    if(target<0||target>=outdoorTimeline.length)return;
    const before=outdoorTimeline[outdoorHistoryIndex],after=outdoorTimeline[target];
    // Only reverse THIS transaction's delta; never restore a historical wallet
    // snapshot that could erase a concurrent salary or invoice.
    if(game.shop.credits!==before.credits){
      outdoorFeedback('Баланс изменился. Повтори операцию после закрытия редактора',true);
      return;
    }
    const delta=after.credits-before.credits;
    const value=game.shop.credits+delta;
    if(!Number.isSafeInteger(value)||value<0||value>1000000000){
      outdoorFeedback('Недостаточно средств для повтора',true);return;
    }
    const revision=game.world.outdoors.revision+1;
    if(revision>100000000){
      outdoorFeedback('Слишком много правок участка',true);return;
    }
    const nextShop={...game.shop,credits:value};
    const finance=recordFinanceChange(game,nextShop,{
      kind:direction<0?'undo':'redo',sourceId:'outdoors-history-'+revision,
      atGameMinute:Math.floor(game.minutes)});
    if(!finance.ok){outdoorFeedback('Ошибка записи финансовой операции',true);return;}
    const next={...game,world:{...game.world,outdoors:{...after.outdoors,revision}},
      shop:finance.shop,financialHistory:finance.financialHistory};
    if(!canWriteGameSave()||!legacyOwnerTopology.ok||currentResidenceId(game)!==legacyOwnerTopology.mapping.dwellingId){
      outdoorFeedback('Сохранение недоступно',true);return;
    }
    try{if(!writeGameCandidate(next).ok){outdoorFeedback('Изменение не сохранено',true);return;}}
    catch{if(mobR4QA)fenceUncertainBoundWrite();else fenceUncertainV1Write();return;}
    game.world=next.world;game.shop=next.shop;game.financialHistory=next.financialHistory;
    outdoorHistoryIndex=target;
    // Snapshot's revision tracks the latest canonical topology for the next
    // undo/redo, while credits and old states remain stable.
    outdoorTimeline[target]={...after,outdoors:JSON.parse(JSON.stringify(game.world.outdoors))};
    renderOutdoorGround();renderOutdoorFeatures();syncOutdoorOwned();updateFamilyBalance();
    for(const id of HOUSEHOLD_IDS)paths[id]={points:null,index:0,id:null};
    clearOutdoorPending(true);
    outdoorFeedback(direction<0?'Отменено: объект/покрытие и баланс восстановлены':
      'Повторено: объект/покрытие и баланс восстановлены');
    updateOutdoorPanel();
  };
  $('outdoor-undo').addEventListener('click',()=>navigateOutdoorHistory(-1));
  $('outdoor-redo').addEventListener('click',()=>navigateOutdoorHistory(1));
  document.addEventListener('keydown',event=>{
    if(outdoorMode&&event.key==='Escape'){event.preventDefault();exitOutdoor();}
  },true);

  // Shared presentation session. All changes are staged and applied by the
  // existing domain editors, including validation of both residents' routes.
  let parcel=null;
  const shell=document.querySelector('.app-shell');
  const tray=installParcelTray(parcelAction);
  // The 3D camera renders in the actual free editing area, rather than
  // centering the house behind a bottom/right overlay on small iPhones.
  function positionParcelViewport(){
    if(!parcel)return;
    const surface=canvas.getBoundingClientRect();
    const panel=$('parcel-editor').getBoundingClientRect();
    if(surface.width<1||surface.height<1||panel.width<1||panel.height<1)return;
    const landscape=surface.width>surface.height&&surface.width>=540;
    if(landscape){
      const fraction=Math.max(.35,Math.min(1,(panel.left-surface.left-8)/surface.width));
      camera.camera.rect=new pc.Vec4(0,0,fraction,1);
      canvas.style.clipPath='inset(0 '+Math.round(surface.width*(1-fraction))+'px 0 0)';
    }else{
      const fraction=Math.max(.45,Math.min(1,(panel.top-surface.top-8)/surface.height));
      // Preserve apparent world scale when bottom tray changes height.
      // Otherwise entering a draft makes the house jump and grow on screen.
      if(parcel.lastViewportFraction){
        const ratio=fraction/parcel.lastViewportFraction;
        if(Number.isFinite(ratio)&&Math.abs(ratio-1)>.001){
          view.distance=Math.max(5.5,Math.min(100,view.distance*ratio));
          cameraUpdate();
        }
      }
      parcel.lastViewportFraction=fraction;
      camera.camera.rect=new pc.Vec4(0,1-fraction,1,fraction);
      canvas.style.clipPath='inset(0 0 '+Math.round(surface.height*(1-fraction))+'px 0)';
    }
  }
  window.addEventListener('resize',()=>{if(parcel)positionParcelViewport();});
  const command=(id,label,detail)=>({id,label,detail});
  const primary=(id,label,disabled=false)=>({id,label,primary:true,disabled});
  const categoryLabels={ground:'Покрытия',objects:'Мебель и свет',plants:'Растения и ограды',garden:'Грядки'};
  const poolLabels={paint:'Добавить воду',erase:'Убрать воду',ladder:'Лестница',steps:'Ступени',board:'Трамплин'};
  const entrySections={'home-build':'house','home-furnish':'furniture','home-outdoors':'yard','home-pool':'pool'};
  const parameterIds=['build-opening-picker','build-height-picker','build-porch-picker','build-roof-picker',
    'build-finish-picker','build-room-controls','build-wall-controls'];
  const titleForBuild=id=>document.querySelector('[data-build-tool="'+id+'"]')?.textContent.replace(/^[^а-яёa-z0-9]+/iu,'')||id;
  function selectValue(id,value){
    const el=$(id);el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));
  }
  function idleParcel(){
    const p=parcel;
    p.stage='browse';p.group=null;p.selected=null;p.first=null;p.tool=null;p.options=false;p.message='';p.flowerBatch=null;p.supportPicker=false;
    if(outdoorMode)clearOutdoorPending(true);
    if(buildMode){clearBuildPending();setBuildTool('camera');}
    if(furnishMode){setEditorView('edit');chooseFurniture(null);}
  }
  function closeDomain(){
    if(outdoorMode)exitOutdoor();
    else if(furnishMode)exitFurniture();
    else if(buildMode)exitBuild();
  }
  function openParcel(section){
    if(!residentAtHome(game,activeHudResident())){toast('Для редактора выбери жителя дома');return;}
    if(!Object.hasOwn(PARCEL_SECTIONS,section))return;
    if(dialogueNeedsDecision(game)||intimacyFrame(physicalSocialView(game)).active||careerPhone.interviewNeedsDecision()){
      toast('Сначала закончи текущее взаимодействие');return;
    }
    const lotEdit=parcel?.lotEdit||captureNativeLotEdit(game,legacyOwnerTopology);
    if(!lotEditCurrent(lotEdit)){toast('Участок изменился. Открой редактор заново.');return;}
    const cameraBefore={...view},fresh=!parcel,previousSection=parcel?.section;
    if(fresh)parcel={lotEdit,oldView:cameraBefore,oldFinger:oneFingerMode,
      oldCameraRect:camera.camera.rect.clone(),oldCanvasClip:canvas.style.clipPath,
      plan:section!=='furniture',journal:createParcelJournal()};
    // Furniture starts tilted, both on fresh entry and on tab transition.
    // Other sections retain their current projection unless opened fresh.
    if(section==='furniture'&&previousSection!=='furniture')parcel.plan=false;
    tray.hide();
    if(section==='house'&&!buildMode){closeDomain();enterBuild();}
    if(section==='furniture'&&!furnishMode){closeDomain();enterFurniture();}
    if(['yard','pool'].includes(section)){
      if(!outdoorMode){closeDomain();enterOutdoor();}
      selectValue('outdoor-category',section==='pool'?'pool':'ground');
    }
    parcel.section=section;shell.dataset.parcel=section;
    setHomeOpen(false);closeGroundWalkMenu();cameraFocus=null;
    oneFingerMode='pan';showCameraMode();cameraGesture.clear();
    idleParcel();
    setView(fresh?parcelCamera({...view,centerX:5,centerZ:0,
      distance:canvas.clientHeight>=canvas.clientWidth?54:42},parcel.plan)
      :section==='furniture'&&previousSection!=='furniture'
        ?parcelCamera(cameraBefore,false):cameraBefore);
    renderParcel();
  }
  function leaveParcel(){
    const previous=parcel;parcelGesture.clear();tray.hide();closeDomain();parcel=null;
    delete shell.dataset.parcel;
    camera.camera.rect=previous.oldCameraRect;
    canvas.style.clipPath=previous.oldCanvasClip;
    oneFingerMode=previous.oldFinger;showCameraMode();setView(previous.oldView);
    $('home-open').focus({preventScroll:true});
  }
  function renderParcel(){
    const p=parcel;if(!p)return;
    const m={section:p.section,stage:p.stage,plan:p.plan,title:PARCEL_SECTIONS[p.section],hint:p.message,
      wallet:balanceQuote(game.shop.credits),choices:[],actions:[],tabs:p.stage==='browse',nodes:[],
      undo:p.stage==='browse'&&p.journal.canUndo,
      redo:p.stage==='browse'&&p.journal.canRedo};
    const pick=(id,label,detail)=>command('pick:'+id,label,detail);
    const group=(id,label,detail)=>command('group:'+id,label,detail);
    if(p.stage==='browse'){
      if(buildMode)m.choices=BUILD_TOOL_GROUPS.map(g=>group(g.id,g.label));
      if(furnishMode)m.choices=[group('shop','Каталог','Мебель и декор'),group('storage','Склад','Свои предметы'),
        group('owned','В комнате','Выбор без поиска на 3D-плане')];
      if(p.section==='yard')m.choices=Object.entries(categoryLabels).map(([id,label])=>group(id,label));
      if(p.section==='pool'){
        m.choices=[group('water','Чаша','Добавить или убрать воду'),group('fixtures','Оснащение','Выходы и трамплины')];
        const missing=(game.world.outdoors.pools||[]).filter(pool=>!poolHasExit(game.world.outdoors,pool.poolId));
        if(missing.length){m.hint='Без выхода: '+missing.length+' чаш. Установи лестницу или ступени.';m.actions=[command('pick:ladder','Установить лестницу · 120 кр.')];}
      }
      m.hint=m.hint||(buildMode?'Выбери инструмент или коснись комнаты.':'Коснись предмета на плане или открой категорию.');
      if(outdoorMode&&(p.section==='pool'?game.world.outdoors.poolFixtures:game.world.outdoors.features)?.length)
        m.choices.push(group('owned','На участке','Выбрать из списка'));
    }else if(p.stage==='list'){
      m.actions=[command('back','Назад')];
      if(p.group==='shop'&&furnishMode){
        const listing=shopListings.find(x=>x.itemId===shopSelectedItemId);
        m.hint=listing?'Выбрано: '+listing.name+' · '+listing.price+' кр.'+
          (game.shop.credits<listing.price?' · можно примерить без покупки':'')
          :'Выбери предмет в каталоге для примерки.';
        // This dock is outside the scrolling catalog and stays visible.
        m.actions.push(primary('try','Примерить',!listing));
      }
      if(p.group==='owned'&&furnishMode){
        m.title='Мебель в комнате';m.choices=game.world.furniture.instances
          .filter(item=>item.location==='home'&&canMoveFurniture(item))
          .map(item=>command('select:'+item.instanceId,editorLabel(item.instanceId),
            '№ '+item.instanceId));
        if(!m.choices.length)m.hint='Подходящей мебели в комнате пока нет.';
      }else if(p.group==='owned'){
        m.title='На участке';m.choices=(poolMode()?game.world.outdoors.poolFixtures:game.world.outdoors.features)
          .map(f=>command('select:'+(f.fixtureId||f.instanceId),f.fixtureId?poolLabels[f.kind]:OUTDOOR_CATALOG[f.itemId]?.name,
            '№ '+(f.fixtureId||f.instanceId)+' · '+(f.fixtureId?'на борту':f.x+' / '+f.z)));
      }else if(buildMode){
        const g=BUILD_TOOL_GROUPS.find(g=>g.id===p.group);
        m.title=g.label;m.choices=g.tools.map(id=>pick(id,titleForBuild(id)));
      }else if(furnishMode){
        const shop=p.group==='shop';m.title=shop?'Каталог':'Склад';
        m.nodes=[$(shop?'furnish-shop':'furnish-warehouse')];
        if(shop&&$('furnish-feedback').dataset.invalid==='true')m.hint=$('furnish-feedback').textContent;
      }else if(poolMode()){
        m.title=p.group==='water'?'Чаша':'Оснащение';
        m.choices=(p.group==='water'?['paint','erase']:['ladder','steps','board']).map(id=>
          pick(id,poolLabels[id],POOL_FIXTURE_PRICES[id]?POOL_FIXTURE_PRICES[id]+' кр.':null));
      }else{
        m.title=categoryLabels[p.group];m.choices=p.group==='ground'
          ?Array.from($('outdoor-ground-kind').options,o=>pick(o.value,o.textContent))
          :activeOutdoorItems().map(d=>pick(d.itemId,d.name,d.price+' кр.'));
      }
    }else if(p.stage==='selected'){
      const f=p.selected;m.title=f.label;m.hint=p.message||'Предмет выбран на участке.';
      // 90° always occupies the middle slot, even after entering a draft.
      m.actions=[command('back','Назад'),command('rotate','↻ 90°'),command('move','Переставить')];
      if(f.kind==='fixture')m.actions[2].label='Повернуть';
      if(f.kind==='room'){
        m.actions=[command('back','Назад')];
        m.choices=['room-duplicate','room-relocate','room-join','paint-room'].map(id=>pick(id,titleForBuild(id)));
      }else if(f.kind==='wall'){
        m.actions=[command('back','Назад')];
        m.choices=['move-wall','erase-wall','door','window','arch','paint-wall','paint-facade'].map(id=>pick(id,titleForBuild(id)));
      }else if(f.kind==='furniture'){
        m.actions=m.actions.filter(a=>a.id==='back'||canMoveFurniture(editorItem(f.id)));
        if(isWindowPanel(editorItem(f.id)?.itemDefinitionId))m.actions=m.actions.map(a=>a.id==='rotate'?{...a,disabled:true,label:'↻ Авто'}:a);
        if(!$('furnish-store').disabled)m.choices.push(command('store','На склад'));
        if(!$('furnish-sell').disabled)m.choices.push(command('sell','Продать…'));
      }else m.choices=[command('sell','Продать…')];
    }else if(p.stage==='draft'){
      m.actions=[command('cancel','Отмена')];
      if(outdoorMode){
        const tool=p.tool,area=outdoorCategory==='ground'||poolMode()&&['paint','erase'].includes(tool);
        m.title=p.selected?.label||(poolMode()?poolLabels[tool]:OUTDOOR_CATALOG[tool]?.name||'Покрытие');
        m.hint=p.message||$('outdoor-preview-text').textContent;m.invalid=!p.message&&$('outdoor-preview-text').dataset.invalid==='true';
        if(area&&p.first)m.actions.push(command('reset','Первый угол'));
        const sale=poolMode()?poolFixtureOperation()==='fixture-remove':$('outdoor-feature-operation').value==='sell';
        if(!area&&!sale)m.actions.push({...command('turn',poolMode()?'↻ Борт':'↻ '+outdoorYaw+'°'),
          disabled:poolMode()&&$('pool-fixture-rotate').disabled});
        m.wallet=balanceQuote(game.shop.credits,outdoorPending?.cost);
        const apply=sale?'Продать':area?(poolMode()?poolLabels[tool]:'Уложить'):p.selected?'Сохранить':'Установить';
        const batch=p.flowerBatch,quote=batch&&flowerBatchQuote(game,batch.itemId);
        if(quote){
          const remaining=batch.requested-batch.placed;
          m.title+=' · '+(batch.placed+1)+' / '+batch.requested;
          m.wallet='Всего '+(batch.requested*quote.price)+' кр. · осталось оплатить '+(remaining*quote.price)+' кр.';
          m.hint=(m.hint?m.hint+' · ':'')+'Баланс '+game.shop.credits+' кр.';
          if(!batch.placed){
            m.choices=[
              {...command('quantity-minus','− 1'),disabled:batch.requested<=1},
              {...command('quantity-plus','+ 1'),disabled:batch.requested>=quote.max}
            ];
          }
          if(remaining>quote.max){
            m.hint='Недостаточно средств или лимита объектов для выбранного количества. Уменьши количество или отмени.';
            m.invalid=true;
          }
          m.actions.push(primary('apply','Купить · '+quote.price+' кр.',!outdoorPending?.ok||remaining>quote.max));
        }else m.actions.push(primary('apply',apply,!outdoorPending?.ok));
      }else if(buildMode){
        m.title=titleForBuild(buildTool);m.wallet='Без оплаты';
        m.hint=p.message||$('build-feedback').textContent;
        m.invalid=!p.message&&$('build-feedback').dataset.invalid==='true';
        const opts=parameterIds.map($).filter(el=>!el.hidden);
        if(opts.length){m.choices=[command('options',p.options?'Скрыть параметры':'Параметры')];if(p.options)m.nodes=opts;}
        if(areaBuildTool(buildTool)&&p.first)m.actions.push(command('reset','Первый угол'));
        m.actions.push(primary('apply',pendingBuild?$('build-apply').textContent:'Применить',!pendingBuild));
      }else{
        const buying=shopPlacing,listing=shopListings.find(x=>x.itemId===shopSelectedItemId);
        m.title=buying?listing?.name:editorLabel(ownedPlacement?.instanceId);
        const status=$(buying?'furnish-preview':'furnish-owned-status');
        m.hint=p.message||status.textContent;m.invalid=status.dataset.invalid==='true';
        m.wallet=balanceQuote(game.shop.credits,buying?listing?.price:0);
        const autoWindow=isWindowPanel(buying?shopSelectedItemId:editorItem(ownedPlacement?.instanceId)?.itemDefinitionId);
        if(autoWindow)m.hint+=' · поворот по стене автоматически';
        m.actions.push({...command('turn',autoWindow?'↻ Авто':'↻ 90°'),disabled:autoWindow||(buying&&$('furnish-preview-turn').disabled)});
        m.actions.push(primary('apply',buying?'Купить':ownedPlacement?.kind==='restore'?'Поставить':'Сохранить',
          $(buying?'furnish-buy':'furnish-owned-confirm').disabled));
        m.choices=[command('auto','Найти место')];
        const placed=buying?{prefabId:listing?.prefabId,itemDefinitionId:listing?.itemId}:editorItem(ownedPlacement?.instanceId);
        if(placeableFor(placed)){
          if(p.supportPicker){
            const ready=new Set(editorContext().readySupportInstanceIds);
            m.choices=game.world.furniture.instances.filter(i=>i.instanceId!==placed?.instanceId&&ready.has(i.instanceId))
              .flatMap(i=>supportSurfacesFor(i).map(s=>command('surface:'+i.instanceId+'/'+s.id,editorLabel(i.instanceId),'Поставить сверху')));
            if(!m.choices.length)m.hint='Подходящие поверхности пока недоступны. Можно поставить предмет на пол.';
            m.choices.push(command('supports','Назад к размещению'));
          }else m.choices.push(command('supports','На поверхность'));
        }
      }
    }
    tray.render(m);
    positionParcelViewport();
  }
  function pickedParcelItem(id){
    const p=parcel;p.tool=id;p.stage='draft';p.first=null;p.options=false;p.message='';p.flowerBatch=null;
    if(buildMode){
      const selection=p.selected;
      setBuildTool(id);
      if(selection?.kind==='room'&&['room-duplicate','room-relocate','paint-room'].includes(id))parcelBuildTap(selection.pos);
      else if(selection?.kind==='wall'&&!areaBuildTool(id))parcelBuildTap(selection.pos);
      else if(areaBuildTool(id))p.message='Коснись первого угла на плане.';
    }else if(outdoorMode){
      if(poolMode()){selectValue('pool-tool',id);selectValue('pool-fixture-operation','fixture-add');}
      else if(outdoorCategory==='ground')selectValue('outdoor-ground-kind',id);
      else{selectValue('outdoor-feature-operation','place');selectValue('outdoor-feature-kind',id);
        if(flowerBatchQuote(game,id))p.flowerBatch={itemId:id,requested:1,placed:0};}
      p.message=outdoorCategory==='ground'||poolMode()&&['paint','erase'].includes(id)?
        'Коснись первой клетки.':'Коснись '+(poolMode()?'бортика у воды.':'свободного места во дворе.');
    }
  }
  function selectOutdoorTarget(id){
    const item=game.world.outdoors.features.find(x=>x.instanceId===id);
    const fixture=(game.world.outdoors.poolFixtures||[]).find(x=>x.fixtureId===id);
    if(!item&&!fixture)return;
    const section=item?'yard':'pool';
    if(parcel.section!==section)openParcel(section);
    selectValue('outdoor-category',item?outdoorSectionFor(OUTDOOR_CATALOG[item.itemId]):'pool');
    if(item){selectValue('outdoor-feature-operation','move');selectValue('outdoor-feature-owned',id);
      showOutdoorFeatureGhost(item,true);}
    else{selectValue('pool-tool',fixture.kind);selectValue('pool-fixture-operation','fixture-move');selectValue('pool-fixture-owned',id);}
    parcel.selected={id,kind:item?'outdoor':'fixture',label:item?OUTDOOR_CATALOG[item.itemId].name:poolLabels[fixture.kind]};
    parcel.tool=item?.itemId||fixture.kind;parcel.stage='selected';parcel.message='';
  }
  function parcelOwnedAction(action){
    const p=parcel,f=p.selected;p.message='';
    if(f.kind==='furniture'){
      if(action==='store'||action==='sell'){
        const before=p.journal.snapshot(game);
        $('furnish-'+action).click();
        p.journal.record(before,game,p.section);
        if(editorItem(f.id)?.location!=='home')idleParcel();
        p.message=$('furnish-feedback').textContent;return;
      }
      $('furnish-'+(action==='rotate'?'rotate':'move')).click();
      if(ownedPlacement)p.stage='draft';return;
    }
    p.stage='draft';
    if(f.kind==='fixture'){
      selectValue('pool-fixture-operation',action==='sell'?'fixture-remove':'fixture-move');
      selectValue('pool-fixture-owned',f.id);
      if(action==='rotate')$('pool-fixture-rotate').click();
      else if(action==='move')p.message='Коснись нового борта.';
    }else{
      selectValue('outdoor-feature-operation',action==='sell'?'sell':'move');
      selectValue('outdoor-feature-owned',f.id);
      if(action==='rotate')$('outdoor-feature-rotate').click();
      else if(action==='move')p.message='Коснись нового места или поверни предмет.';
    }
  }
  function navigateParcelJournal(direction){
    const p=parcel;
    if(!p||!lotEditCurrent(p.lotEdit)){toast('Участок изменился. Открой редактор заново.');return;}
    const step=p.journal.preview(game,direction);
    const fail=reason=>{
      p.message=({
        'balance-changed':'Семейный баланс изменился. Историю этой сессии больше нельзя применить.',
        'world-changed':'Другой редактор изменил объект. История заблокирована для защиты сохранения.',
        'insufficient-credits':'Недостаточно средств для повторения покупки.',
        'empty-history':'Пока нечего отменять или повторять.',
        'save-failed':'Не удалось записать сохранение. Изменения не применены.'
      })[reason]||('Невозможно безопасно применить историю: '+reason);
      renderParcel();
    };
    if(!step.ok){fail(step.reason);return;}
    const windowGuard=validateWindowMounts(step.world.construction||game.world.construction,step.world.furniture||game.world.furniture);
    if(!windowGuard.ok){fail(windowGuard.reason);return;}
    const supportGuard=validateSupportHeight(step.world.furniture||game.world.furniture,BUILD_WALL_HEIGHTS[(step.world.construction||game.world.construction).wallHeightClass||'normal'].value);
    if(!supportGuard.ok){fail(supportGuard.reason);return;}
    if(step.poolChange){
      // Only the canonical pool editor may change basin/fixture topology.
      const outdoors=step.world.outdoors;
      const proposal=previewPoolHistory(game,{
        pools:Array.isArray(outdoors.pools)?outdoors.pools:[],
        poolFixtures:Array.isArray(outdoors.poolFixtures)?outdoors.poolFixtures:[]});
      if(!proposal.ok||proposal.balance!==step.credits){
        fail(proposal.reason||'pool-history-price-mismatch');return;
      }
      const result=commitPoolPreviewPersisted(game,proposal,next=>{
        if(!canWriteGameSave())return false;
        try{return writeGameCandidate(next).ok;}
        catch{return false;}
      });
      if(!result.ok){fail(result.reason);return;}
      game.world=result.root.world;game.shop=result.root.shop;
      game.financialHistory=result.root.financialHistory;
    }else{
      const guard=protectPoolFromWorldEdit(game,step.world);
      if(!guard.ok){fail(guard.reason);return;}
      const receipt=recordFinanceChange(game,{...game.shop,credits:step.credits},{
        kind:direction<0?'undo':'redo',
        sourceId:'parcel-history-'+game.world.outdoors.revision+'-'+
          (game.financialHistory?.nextId||1),
        atGameMinute:Math.floor(game.minutes)});
      if(!receipt.ok){fail(receipt.reason);return;}
      const next={...game,world:{...game.world,...step.world},
        shop:receipt.shop,financialHistory:receipt.financialHistory};
      if(!canWriteGameSave()){fail('save-failed');return;}
      try{if(!writeGameCandidate(next).ok){fail('save-failed');return;}}
      catch{fail('save-failed');return;}
      game.world=next.world;game.shop=next.shop;
      game.financialHistory=next.financialHistory;
    }
    p.journal.advance(direction);
    if(step.changed.includes('outdoors')){
      poolVisual.sync(game.world.outdoors);renderOutdoorGround();
      renderOutdoorFeatures();syncOutdoorOwned();syncPoolOwned();
    }
    if(step.changed.includes('furniture')){
      updateDecorNodes();refreshLocalMoods();
      renderWarehouse();renderMarket();
    }
    if(step.changed.includes('construction')){syncConstructionRender(true);updateDecorNodes();}
    updateFamilyBalance();
    for(const id of HOUSEHOLD_IDS)paths[id]={points:null,index:0,id:null};
    // Reinitialize native domain sessions from authoritative restored data;
    // their old internal snapshots must not resurrect stale money or objects.
    const section=p.section;
    closeDomain();openParcel(section);
    p.message=direction<0?'Изменение отменено · баланс и предметы сохранены':
      'Изменение возвращено · баланс и предметы сохранены';
    renderParcel();
  }
  function parcelAction(action){
    if(!parcel)return;
    const p=parcel,[verb,value]=action.split(':');
    if(action!=='exit'&&!lotEditCurrent(p.lotEdit)){toast('Участок изменился. Открой редактор заново.');return;}
    if(verb==='section'){
      if(value!==p.section){
        if(p.stage==='draft'&&!window.confirm('Сменить раздел и отменить текущий черновик?'))return;
        openParcel(value);
      }
      return;
    }
    if(action==='exit'){
      if(p.stage==='draft'&&!window.confirm('Выйти и сбросить текущий черновик?'))return;
      leaveParcel();return;
    }
    if(action==='view'){p.plan=!p.plan;setView(parcelCamera(view,p.plan));}
    else if(action.startsWith('zoom-'))setView({...view,distance:Math.max(5.5,Math.min(100,view.distance*(action==='zoom-in'?.8:1.25)))});
    else if(action==='back'||action==='cancel'){
      const batch=p.flowerBatch;idleParcel();
      if(batch?.placed)p.message='Размещено '+batch.placed+' из '+batch.requested+' · остальные не оплачены.';
    }else if(action==='quantity-minus'||action==='quantity-plus'){
      const batch=p.flowerBatch,quote=batch&&flowerBatchQuote(game,batch.itemId);
      if(p.stage==='draft'&&batch&&!batch.placed&&quote){
        const next=batch.requested+(action==='quantity-plus'?1:-1);
        if(next>=1&&(next<=quote.max||next<batch.requested))batch.requested=next;
      }
    }
    else if(verb==='group'){
      p.stage='list';p.group=value;p.message='';
      if(furnishMode)setEditorView(value==='shop'?'shop':'warehouse');
      if(p.section==='yard'&&value!=='owned')selectValue('outdoor-category',value);
    }else if(action==='try'&&furnishMode&&p.stage==='list'&&p.group==='shop'){
      if(shopSelectedItemId&&!shopPlacing){
        $('furnish-buy').click();
        if(shopPlacing){p.stage='draft';p.message='';}
      }
    }else if(verb==='pick')pickedParcelItem(value);
    else if(verb==='select'){
      if(furnishMode){
        const item=editorItem(value);
        if(item?.location==='home'&&canMoveFurniture(item)){
          chooseFurniture(value);
          p.selected={id:value,kind:'furniture',label:editorLabel(value)};
          p.stage='selected';p.message='';
        }else p.message='Предмет недоступен для перестановки.';
      }else selectOutdoorTarget(value);
    }
    else if(['move','rotate','sell','store'].includes(action))parcelOwnedAction(action);
    else if(action==='reset'){
      p.first=null;if(buildMode)clearBuildPending();else clearOutdoorPending(true);
      p.message='Коснись первого угла.';
    }else if(action==='options')p.options=!p.options;
    else if(action==='turn'){
      p.message='';$(outdoorMode?(poolMode()?'pool-fixture-rotate':'outdoor-feature-rotate'):
        shopPlacing?'furnish-preview-turn':'furnish-owned-turn').click();
    }else if(action==='supports'&&furnishMode&&p.stage==='draft')p.supportPicker=!p.supportPicker;
    else if(verb==='surface'&&furnishMode&&p.stage==='draft'){
      const [parentId,surfaceId]=value.split('/'),yaw=shopPlacing?shopPose?.yaw??0:ownedPlacement?.pose?.yaw??0;
      const placed=shopPlacing?{prefabId:shopSelected,itemDefinitionId:shopSelectedItemId}:editorItem(ownedPlacement?.instanceId);
      const candidates=surfacePlacementCandidates(game.world.furniture,parentId,surfaceId,yaw,placed);
      const quote=pose=>shopPlacing?buyMarketItem(game.world.furniture,game.shop,shopSelectedItemId,pose,editorContext()):quoteOwnedPlacement(game.world.furniture,game.shop,ownedPlacement.kind,ownedPlacement.instanceId,pose,editorContext());
      const pose=candidates.find(pose=>quote(pose).ok)||candidates[0];
      if(pose){if(shopPlacing){shopPose=pose;shopManualPose=true;renderMarket();}
        else if(ownedPlacement){ownedPlacement.pose=pose;renderOwnedPlacement();}}
      p.supportPicker=false;p.message='';
    }else if(action==='auto')$(shopPlacing?'furnish-preview-auto':'furnish-owned-auto').click();
    else if(action==='apply'){
      p.message='';
      const id=outdoorMode?'outdoor-apply':buildMode?'build-apply':shopPlacing?'furnish-buy':'furnish-owned-confirm';
      const before=p.journal.snapshot(game);
      $(id).click();
      if(p.journal.record(before,game,p.section)){
        const message=$(outdoorMode?'outdoor-preview-text':buildMode?'build-feedback':'furnish-feedback').textContent;
        const batch=p.flowerBatch;
        if(batch&&outdoorMode){
          batch.placed++;
          if(batch.placed<batch.requested&&flowerBatchQuote(game,batch.itemId)?.max>0){
            p.message='Размещено '+batch.placed+' из '+batch.requested+' · коснись следующего свободного места.';
          }else{
            idleParcel();p.message='Размещено '+batch.placed+' из '+batch.requested+' · '+message+
              (batch.placed<batch.requested?' · остаток не оплачен':'');
          }
        }else{idleParcel();p.message=message;}
      }else if(furnishMode)p.message=$('furnish-feedback').textContent;
    }else if(action==='undo'||action==='redo'){
      navigateParcelJournal(action==='undo'?-1:1);return;
    }
    renderParcel();
  }
  function parcelBuildTap(pos){
    const p=parcel,hit=editorFloorAt(pos);
    if(!hit){p.message='Коснись места внутри участка.';return;}
    const at=buildSnap(hit);
    if(areaBuildTool(buildTool)){
      clearBuildPending();
      if(!p.first){p.first=at;p.message='Коснись противоположного угла.';}
      else{const cmd=buildCommand(p.first,at);showBuildGhost(p.first,at);p.message='';stageBuild(cmd);}
    }else{
      p.message='';clearBuildPending();
      const wallEdge=buildWallAtScreen(pos);
      buildDrag={pointerId:-1,from:at,to:at,hit,wallEdge};
      endBuildDrag({pointerId:-1,clientX:pos.x,clientY:pos.y});
    }
  }
  function parcelTap(pos){
    if(!parcel||!lotEditCurrent(parcel.lotEdit))return;
    const p=parcel;
    if(p.stage==='draft'){
      p.message='';
      if(buildMode)parcelBuildTap(pos);
      else if(outdoorMode){
        const hit=outdoorSurfaceAtScreen(pos),area=outdoorCategory==='ground'||poolMode()&&['paint','erase'].includes(p.tool);
        if(!hit){
          if(!area||p.first){clearOutdoorPending(true);p.message='Выбери место внутри участка.';}
        }else if(area){
          if(!p.first){p.first=hit;paintGhostFrom(hit,hit);p.message='Коснись противоположной клетки.';}
          else{paintGhostFrom(p.first,hit);if(poolMode())previewPoolTilesOn(p.first,hit);
            else previewOutdoorSelection(p.first,hit,$('outdoor-ground-kind').value);}
        }else if(poolMode())previewPoolFixtureOn(hit);
        else if($('outdoor-feature-operation').value!=='sell'){
          outdoorPose={x:outdoorSnap(hit.x),z:outdoorSnap(hit.z),yaw:outdoorYaw};previewOutdoorObject(outdoorPose);
        }
      }else{
        const point=editorFloorAt(pos);
        if(point){const floor={x:snapFurnitureCoordinate(point.x),z:snapFurnitureCoordinate(point.z)};
          if(shopPlacing){shopPose=supportDraftAt(pos,shopPose?.yaw||0,{...floor,yaw:shopPose?.yaw||0});shopManualPose=true;renderMarket();}
          else if(ownedPlacement){ownedPlacement.pose=supportDraftAt(pos,ownedPlacement.pose.yaw,{...floor,yaw:ownedPlacement.pose.yaw});renderOwnedPlacement();}}
      }
    }else if(p.stage==='browse'||p.stage==='selected'){
      const target=worldTargetAt(pos);
      if(target?.kind==='outdoor'||target?.kind==='pool-fixture'){
        if(!outdoorMode)openParcel(target.fixtureId?'pool':'yard');
        selectOutdoorTarget(target.fixtureId||target.instanceId);
      }else if(buildMode){
        const wall=buildWallAtScreen(pos),at=editorFloorAt(pos),
          room=at&&constructionRoomSelection(game.world.construction,at,{allowStarter:true});
        if(wall?.id){
          selectBuildWall(wall);p.selected={kind:'wall',id:wall.id,label:'Стена · '+wall.id,pos};
          p.stage='selected';p.message='';
        }else if(room?.ok){p.selected={kind:'room',label:'Комната · '+room.room.cells.length*.25+' м²',pos};p.stage='selected';p.message='';}
        else idleParcel();
      }else{
        const id=editorFurnitureAt(pos);
        if(id){
          if(!furnishMode)openParcel('furniture');
          chooseFurniture(id);parcel.selected={id,kind:'furniture',label:editorLabel(id)};parcel.stage='selected';parcel.message='';
        }else idleParcel();
      }
    }
    renderParcel();
  }
  $('home-panel').addEventListener('click',event=>{
    const section=entrySections[event.target.closest('button')?.id];
    if(section){event.stopPropagation();openParcel(section);}
  },true);
  // Catalog and parameter controls retain their own SKU and validation handlers.
  for(const type of ['click','change'])$('parcel-editor').addEventListener(type,event=>{
    if(!parcel||!event.target.closest('.parcel-native'))return;
    if(furnishMode&&(shopPlacing||ownedPlacement)){parcel.stage='draft';parcel.message='';}
    if(buildMode)parcel.message='';
    renderParcel();
  });
  window.addEventListener('keydown',event=>{
    if(parcel&&event.key==='Escape'){
      event.preventDefault();event.stopImmediatePropagation();
      parcelAction(parcel.stage==='browse'?'exit':'back');
    }
  },true);

  canvas.addEventListener('pointerdown',event=>{
    if(studioSuspended||world03MapPause||world03VisualFault)return;
    if(neighborhoodScene)cityFollow=false;
    cameraFocus=null;
    viewportHealth.markInput(performance.now());
    if(event.pointerType==='mouse'&&event.button!==0)return;
    if(dialogueNeedsDecision(game))return;
    if(event.cancelable)event.preventDefault();
    try{canvas.setPointerCapture?.(event.pointerId);}catch{/* iOS capture may fail */}
    const point=gesturePoint(event),now=performance.now();
    if(buildMode){
      clearBuildPending();
      if(buildDrag){
        const last=buildDrag.last;
        buildDrag=null;buildGhost.enabled=false;cameraGesture.clear();
        if(last&&last.id!==point.id)cameraGesture.begin(last,now);
        cameraGesture.begin(point,now);
        return;
      }
      if(buildTool!=='camera'&&!['roof-auto','roof-clear','wall-height',
        'paint-facade-all'].includes(buildTool)&&
        cameraGesture.count()===0){
        const raw=editorFloorAt(point);
        const pickWall=['move-wall','door','window','arch','change-opening','erase-wall','room-join',
          'remove-opening','paint-wall','sample-finish','paint-facade',
          'porch-add','porch-remove'].includes(buildTool);
        const wallEdge=pickWall?buildWallAtScreen(point):null;
        if(pickWall&&!wallEdge&&buildTool==='move-wall')
          buildFeedback('Коснись нужной стены или передвинь камеру свайпом по пустому участку');
        // Swiping empty background pans even when a wall tool is selected.
        if(raw&&(!pickWall||wallEdge||buildTool==='sample-finish')){
          const from=buildSnap(raw);
          buildDrag={pointerId:event.pointerId,from,to:from,hit:raw,last:point,wallEdge};
          showBuildGhost(from,from);return;
        }
      }
      cameraGesture.begin(point,now);return;
    }
    if(outdoorMode){
      if(outdoorDrag){
        // Second finger cancels paint rather than committing a giant rectangle.
        // Feed both contacts back to the camera for true pinch/orbit.
        const first=outdoorDrag.last;
        clearOutdoorPending(true);cameraGesture.clear();
        if(first&&first.id!==point.id)cameraGesture.begin(first,now);
        cameraGesture.begin(point,now);return;
      }
      if(outdoorTool==='paint'&&cameraGesture.count()===0&&
        (poolMode()?(['paint','erase'].includes(poolTool())||
          poolFixtureOperation()!=='fixture-remove'):
          outdoorCategory==='ground'||$('outdoor-feature-operation').value!=='sell')){
        const ground=outdoorSurfaceAtScreen(point);
        if(ground&&(ground.kind==='yard'||poolMode()&&ground.kind==='pool-water')){
          outdoorPending=null;
          outdoorDrag={pointerId:event.pointerId,from:ground,to:ground,last:point};
          if(outdoorCategory==='ground'||poolMode()&&['paint','erase'].includes(poolTool()))
            paintGhostFrom(ground,ground);
          else if(poolMode())paintGhostFrom(ground,ground);
          else{
            outdoorPose={x:outdoorSnap(ground.x),z:outdoorSnap(ground.z),yaw:outdoorYaw};
            showOutdoorFeatureGhost(outdoorPose);
          }
          outdoorFeedback(poolMode()?'Выбери воду/бортик · после отпускания покажу цену':
            outdoorCategory==='ground'
              ?'Выдели прямоугольник · после отпускания покажу цену'
              :'Выбери место · после отпускания проверю проходы');
          updateOutdoorPanel();
          return;
        }
      }
      cameraGesture.begin(point,now);return;
    }
    if(furnishMode&&editDrag){
      // Two fingers always win over furniture. Re-seed the original
      // captured touch before adding the second for seamless pinch/pan.
      const first=editDrag.lastPoint;
      cancelEditorDrag();
      cameraGesture.clear();
      if(first&&first.id!==point.id)cameraGesture.begin(first,now);
    }
    if(furnishMode)cancelPendingGrab();
    if(furnishMode&&shopPlacing)shopSwipeRawPose=null;
    if(furnishMode&&ownedPlacement)ownedSwipeRawPose=null;
    cameraGesture.begin(point,now);
    armFurnitureHold(event,now);
  });
  // Track user input even when an editor consumes the pointer event before
  // it reaches cameraGesture (otherwise a frozen camera looks like no input).
  window.addEventListener('pointermove',()=>viewportHealth.markInput(performance.now()),true);
  // Global listeners survive canvas leaving the viewport on iOS Safari.
  // Separate capture listener preserves the furniture VM touch contract.
  window.addEventListener('pointermove',event=>{
    if(!outdoorMode||outdoorDrag?.pointerId!==event.pointerId)return;
    if(event.cancelable)event.preventDefault();
    const hit=outdoorSurfaceAtScreen(gesturePoint(event));
    outdoorDrag.last=gesturePoint(event);
    if(hit&&(hit.kind==='yard'||poolMode()&&hit.kind==='pool-water')){
      outdoorDrag.to=hit;
      if(outdoorCategory==='ground'||poolMode())paintGhostFrom(outdoorDrag.from,outdoorDrag.to);
      else{
        outdoorPose={x:outdoorSnap(hit.x),z:outdoorSnap(hit.z),yaw:outdoorYaw};
        showOutdoorFeatureGhost(outdoorPose);
      }
    }
    event.stopImmediatePropagation?.();
  },true);
  window.addEventListener('pointermove',event=>{
    if(!buildMode||buildDrag?.pointerId!==event.pointerId)return;
    if(event.cancelable)event.preventDefault();
    const raw=editorFloorAt(gesturePoint(event));
    buildDrag.last=gesturePoint(event);
    if(raw){
      const next=buildSnap(raw);
      if(next.x!==buildDrag.to.x||next.z!==buildDrag.to.z){
        buildDrag.to=next;showBuildGhost(buildDrag.from,next);
      }
    }
    event.stopImmediatePropagation?.();
  },true);
  window.addEventListener('pointermove',event=>{
    if(studioSuspended)return;
    if(furnishMode&&editDrag?.pointerId===event.pointerId){
      if(event.cancelable)event.preventDefault();
      moveEditorDrag(event);return;
    }
    if(furnishMode&&holdGesture.pending){
      if(holdGesture.move(gesturePoint(event))==='camera'){
        // The same pointer motion continues into cameraGesture.move below:
        // no dead zone, no camera jump and no transient furniture move.
        cancelPendingGrab();
      }
    }
    if(!cameraGesture.count())return;
    if(dialogueNeedsDecision(game)){
      cancelPendingGrab();cameraGesture.clear();return;
    }
    const result=cameraGesture.move(gesturePoint(event),view,
      canvas.clientHeight,{oneFinger:furnishMode&&ownedPlacement
        ?'placement':furnishMode&&shopPlacing&&oneFingerMode==='pan'
          ?'placement':oneFingerMode});
    if(result.placementDelta&&furnishMode&&shopPlacing&&shopPose){
      if(event.cancelable)event.preventDefault();
      const {dx,dy}=result.placementDelta;
      // Accumulate sub-grid deltas: slow swipes must not get swallowed by snap.
      shopSwipeRawPose=dragShopPlacement(view,shopSwipeRawPose||shopPose,
        dx,dy,canvas.clientHeight,'lot');
      if(shopSwipeRawPose){
        const pose=supportDraftAt(gesturePoint(event),shopPose.yaw,{x:snapFurnitureCoordinate(shopSwipeRawPose.x),
          z:snapFurnitureCoordinate(shopSwipeRawPose.z),yaw:shopPose.yaw},null,shopSwipeRawPose);
        if(pose.x!==shopPose.x||pose.z!==shopPose.z||JSON.stringify(pose.support??null)!==JSON.stringify(shopPose.support??null)){
          shopPose=pose;shopManualPose=true;renderMarket();
        }
      }
    }
    if(result.placementDelta&&furnishMode&&ownedPlacement){
      if(event.cancelable)event.preventDefault();
      const {dx,dy}=result.placementDelta;
      ownedSwipeRawPose=dragShopPlacement(view,ownedSwipeRawPose||ownedPlacement.pose,
        dx,dy,canvas.clientHeight,'lot');
      if(ownedSwipeRawPose){
        const pose=supportDraftAt(gesturePoint(event),ownedPlacement.pose.yaw,{x:snapFurnitureCoordinate(ownedSwipeRawPose.x),
          z:snapFurnitureCoordinate(ownedSwipeRawPose.z),
          yaw:ownedPlacement.pose.yaw},null,ownedSwipeRawPose);
        if(pose.x!==ownedPlacement.pose.x||pose.z!==ownedPlacement.pose.z||JSON.stringify(pose.support??null)!==JSON.stringify(ownedPlacement.pose.support??null)){
          ownedPlacement.pose=pose;renderOwnedPlacement();
        }
      }
    }
    if(result.changed){
      cameraFocus=null;
      if(event.cancelable)event.preventDefault();
      // Two-finger orbit/pinch never teleports a shop item.
      setView(result.view);
    }
  });
  // CSS-pixel tap -> PlayCanvas camera ray -> nearest ACTUAL registered 3D
  // piece. An object behind the sofa/counter does not win because it has a
  // closer 2D icon, and furniture stays selectable with labels hidden.
  const worldTargetAt=pos=>{
    const rect=canvas.getBoundingClientRect();
    const x=pos.x-rect.left,y=pos.y-rect.top;
    const near=camera.camera.screenToWorld(x,y,camera.camera.nearClip);
    const far=camera.camera.screenToWorld(x,y,camera.camera.farClip);
    const residents=[];
    for(const id of HOUSEHOLD_IDS){
      if(id===activeHudResident()||!sceneActor(id)||!reactionRigs[id]||showerStates[id]?.active||
        toiletStates[id]?.active||!workPresenceView(residentWorkPhase(game,id)).hitTestable)continue;
      const p=reactionRigs[id].avatar?.getPosition();
      if(!p)continue;
      const half=.43;
      residents.push({kind:'resident',id,bounds:{
        min:{x:p.x-half,y:p.y-.06,z:p.z-half},
        max:{x:p.x+half,y:p.y+2.26,z:p.z+half}
      }});
    }
    for(const [id,node] of casFigures){
      if(id===activeHudResident()||!node.enabled||!workPresenceView(residentWorkPhase(game,id)).hitTestable)continue;
      const p=node.getPosition(),half=.43;
      residents.push({kind:'resident',id,bounds:{min:{x:p.x-half,y:p.y-.06,z:p.z-half},max:{x:p.x+half,y:p.y+2.26,z:p.z+half}}});
    }
    // The movable coffee table must block object rays at its *new* position.
    const blockers=game.world.furniture.instances
      .filter(i=>i.prefabId==='table'&&i.location==='home')
      .map(table=>{
        const r=instanceRect(table,FURNITURE_CATALOG.table.footprint);
        return {kind:'blocker',id:'coffee-table',bounds:{
          min:{x:r.minX,y:.28,z:r.minZ},max:{x:r.maxX,y:.48,z:r.maxZ}
        }};
      });
    const movedVolumes=hitVolumes.map(volume=>{
      if(!volume.fixtureType)return volume;
      const originalId=LEGACY_FURNITURE_IDS[volume.fixtureType];
      const present=game.world.furniture.instances.some(item=>
        item.instanceId===originalId&&item.location==='home');
      if(!present)return null; // Sold/stored starter cannot intercept taps.
      const bounds=furnitureBounds(game.world,volume.fixtureType,
        volume.bounds,originalId);
      return bounds?{...volume,bounds,...(volume.kind==='object'?{instanceId:originalId}:{})}:null;
    }).filter(Boolean).concat(game.world.furniture.instances
      .filter(item=>item.location==='home'&&
        Object.values(UTILITY_FURNITURE).some(p=>p.prefabId===item.prefabId))
      .map(item=>{
        const p=FURNITURE_CATALOG[item.prefabId];
        const rect=instanceRect(item,p.footprint);
        return {kind:'object',id:p.actionId,instanceId:item.instanceId,
          bounds:{min:{x:rect.minX,y:.04,z:rect.minZ},
            max:{x:rect.maxX,y:item.prefabId==='wardrobe'?2.52:
              item.prefabId==='dresser'?1.17:item.prefabId==='mirror'?2.15:1.94,
              z:rect.maxZ}}};
      }));
    // Cloned sofa has a real, movable scene node but no authored touchBoxes.
    // Raycasting its rotated saved footprint preserves exact instance identity.
    const sofaCopies=game.world.furniture.instances
      .filter(item=>item.prefabId==='sofa'&&item.location==='home'&&
        item.instanceId!=='home-sofa-1')
      .map(item=>{
        const r=instanceRect(item,FURNITURE_CATALOG.sofa.footprint);
        return {kind:'object',id:'sofa',instanceId:item.instanceId,
          bounds:{min:{x:r.minX,y:0,z:r.minZ},
            max:{x:r.maxX,y:1.08,z:r.maxZ}}};
      });
    const bedCopies=game.world.furniture.instances
      .filter(item=>item.prefabId==='bed'&&item.location==='home'&&
        item.instanceId!=='home-bed-1')
      .map(item=>{
        const r=instanceRect(item,FURNITURE_CATALOG.bed.footprint);
        return {kind:'object',id:'bed',instanceId:item.instanceId,
          bounds:{min:{x:r.minX,y:0,z:r.minZ},
            max:{x:r.maxX,y:1.42,z:r.maxZ}}};
      });
    const tvCopies=game.world.furniture.instances
      .filter(item=>item.prefabId==='tv'&&item.location==='home'&&
        item.instanceId!=='home-tv-1')
      .map(item=>{
        const r=instanceRect(item,FURNITURE_CATALOG.tv.footprint);
        return {kind:'object',id:'tv',instanceId:item.instanceId,
          bounds:{min:{x:r.minX,y:0,z:r.minZ},max:{x:r.maxX,y:1.97,z:r.maxZ}}};
      });
    const bookshelves=game.world.furniture.instances
      .filter(item=>item.prefabId==='bookcase'&&item.location==='home')
      .map(item=>{
        const r=instanceRect(item,FURNITURE_CATALOG.bookcase.footprint);
        return {kind:'object',id:'hobby',instanceId:item.instanceId,
          bounds:{min:{x:r.minX,y:0,z:r.minZ},
            max:{x:r.maxX,y:2.05,z:r.maxZ}}};
      });
    const diningTables=game.world.furniture.instances
      .filter(item=>item.prefabId==='diningtable'&&item.location==='home')
      .map(item=>{
        const r=instanceRect(item,FURNITURE_CATALOG.diningtable.footprint);
        return {kind:'object',id:'dining',instanceId:item.instanceId,
          bounds:{min:{x:r.minX,y:0,z:r.minZ},max:{x:r.maxX,y:1.08,z:r.maxZ}}};
      });
    // F4D bought chairs are real ray targets: one tappable action per instance.
    const chairSeats=game.world.furniture.instances
      .filter(item=>['chair','armchair'].includes(item.prefabId)&&item.location==='home')
      .map(item=>{
        const r=instanceRect(item,FURNITURE_CATALOG[item.prefabId].footprint);
        return {kind:'object',id:'seat',instanceId:item.instanceId,
          bounds:{min:{x:r.minX,y:0,z:r.minZ},
            max:{x:r.maxX,y:item.prefabId==='armchair'?1.7:1.6,z:r.maxZ}}};
      });
    const musicStations=game.world.furniture.instances
      .filter(item=>item.prefabId==='music'&&item.location==='home')
      .map(item=>{
        const r=instanceRect(item,FURNITURE_CATALOG.music.footprint);
        return {kind:'object',id:'music',instanceId:item.instanceId,
          bounds:{min:{x:r.minX,y:0,z:r.minZ},
            max:{x:r.maxX,y:1.3,z:r.maxZ}}};
      });
    const finishedArt=allArtwork().map((work,index)=>{
      const source=game.world.furniture.instances.find(i=>i.instanceId===work.easelInstanceId);
      const origin=work.origin||(source?{x:source.x,z:source.z,yaw:source.yaw}:null);
      const pos=artworkDisplayPose(work,index,origin,game.world.construction);
      if(!pos)return null;
      return {kind:'artwork',id:work.id,work,
        bounds:pos.wall
          ?{min:{x:pos.x-.38,y:pos.y-.44,z:pos.z-.13},
            max:{x:pos.x+.38,y:pos.y+.44,z:pos.z+.13}}
          :{min:{x:pos.x-.39,y:.25,z:pos.z-.39},
            max:{x:pos.x+.39,y:1.23,z:pos.z+.39}}};
    }).filter(Boolean);
    const kitchenAppliances=game.world.furniture.instances
      .filter(item=>['stove','prep','sink'].includes(item.prefabId)&&item.location==='home')
      .map(item=>{
        const r=instanceRect(item,FURNITURE_CATALOG[item.prefabId].footprint);
        return {kind:'object',id:FURNITURE_CATALOG[item.prefabId].actionId,
          instanceId:item.instanceId,bounds:{min:{x:r.minX,y:0,z:r.minZ},
            max:{x:r.maxX,y:1.66,z:r.maxZ}}};
      });
    // Every purchased outdoor item has a real 3D pick volume. Decorative
    // items offer a queued walk nearby; the bench offers queued rest.
    const poolTargets=(game.world.outdoors?.poolFixtures||[]).map(item=>{
      const pose=poolFixtureVisualPose(item);
      if(!pose)return null;
      return {kind:'pool-fixture',id:item.kind,fixtureId:item.fixtureId,poolId:item.poolId,
        // A ladder is only a few thin rails. Give its visible footprint a
        // stable, bounded touch volume without changing pool world geometry.
        bounds:{min:{x:pose.x-.38,y:-.54,z:pose.z-.38},
          max:{x:pose.x+.38,y:.48,z:pose.z+.38}}};
    }).filter(Boolean);
    const outdoorTargets=(game.world.outdoors?.features||[])
      .map(item=>{
        const rect=outdoorFeatureRect(item),def=OUTDOOR_CATALOG[item.itemId];
        if(!rect||!def)return null;
        const height=def.category==='tree'?3.10:
          def.category==='light'?(item.itemId==='light.standing'?3.05:1.85):
          def.category==='shrub'?1.12:
          def.category==='flower'?.48:
          def.category==='fence'?1.12:
          // Preserve C1's garden hit-volume while polishing its visual stages.
          item.itemId==='garden.bench'?1.20:
          item.itemId==='garden.grill'?1.85:1.24;
        // A tiny flower/path lamp can render smaller than a finger on a
        // zoomed-out iPhone. Expand only its selectable volume, never its
        // saved footprint, route blocker, physics or purchase placement.
        const small=def.walkThrough||item.itemId==='light.path';
        const radius=small?0.36:0;
        return {kind:'outdoor',id:item.itemId,instanceId:item.instanceId,
          bounds:{min:{x:small?Math.min(rect.minX,item.x-radius):rect.minX,
            y:-.49,z:small?Math.min(rect.minZ,item.z-radius):rect.minZ},
            max:{x:small?Math.max(rect.maxX,item.x+radius):rect.maxX,
              y:Math.max(height-.53,small?0.12:-.53),
              z:small?Math.max(rect.maxZ,item.z+radius):rect.maxZ}}};
      }).filter(Boolean);
    const easels=game.world.furniture.instances
      .filter(item=>item.prefabId==='easel'&&item.location==='home')
      .map(item=>{
        const r=instanceRect(item,FURNITURE_CATALOG.easel.footprint);
        return {kind:'object',id:'paint',instanceId:item.instanceId,
          bounds:{min:{x:r.minX,y:0,z:r.minZ},max:{x:r.maxX,y:2.02,z:r.maxZ}}};
      });
    return pickWorldRayTarget(near,far,
      [...residents,...finishedArt,...sofaCopies,...bedCopies,...tvCopies,...bookshelves,...diningTables,...chairSeats,...musicStations,...kitchenAppliances,...easels,...outdoorTargets,...poolTargets,...movedVolumes,...blockers]);
  };
  // QA only: locate an unobstructed screen point of an actual installed
  // object. No synthetic selection or command; the test must touch the canvas.
  if(furnitureVisualMode==='qa')window.__LifeSimObjectTapQA=(instanceId)=>{
    const indoor=game.world.furniture.instances.find(i=>i.instanceId===instanceId&&i.location==='home');
    const outdoor=!indoor&&(game.world.outdoors?.features||[]).find(i=>i.instanceId===instanceId);
    const item=indoor||outdoor;
    if(!item)return null;
    const rect=canvas.getBoundingClientRect();
    const candidates=[0,.18,-.18,.36,-.36];
    for(const y of (outdoor?[-.3,-.15,0,.1,.3,.65]:[.65,.95,.35,1.15]))for(const dx of candidates)for(const dz of candidates){
      const p=camera.camera.worldToScreen(new pc.Vec3(item.x+dx,y,item.z+dz));
      const x=Math.round(rect.left+p.x),yy=Math.round(rect.top+p.y);
      if(document.elementFromPoint(x,yy)!==canvas)continue;
      const hit=worldTargetAt({x,y:yy});
      if(hit?.kind===(outdoor?'outdoor':'object')&&hit.instanceId===instanceId)return {x,y:yy};
    }
    return null;
  };
  if(furnitureVisualMode==='qa')window.__LifeSimFocusObjectQA=(instanceId,yaw)=>{
    const indoor=game.world.furniture.instances.find(i=>i.instanceId===instanceId&&i.location==='home');
    const outdoor=!indoor&&(game.world.outdoors?.features||[]).find(i=>i.instanceId===instanceId);
    const item=indoor||outdoor;
    if(!item)return false;
    cameraFocus=null;setView({centerX:item.x,centerY:outdoor?0:.6,centerZ:item.z,yaw,pitch:outdoor?50:36,distance:outdoor?8:6.5});
    return true;
  };
  if(furnitureVisualMode==='qa')window.__LifeSimPrepIngredientsQA=id=>{
    const fixture=decorNodes.get(id);return fixture?prepIngredientsReceipt(pc,fixture):null;
  };
  if(furnitureVisualMode==='qa')window.__LifeSimPrepBowlQA=id=>{
    const fixture=decorNodes.get(id);return fixture?prepBowlReceipt(pc,fixture):null;
  };
  if(furnitureVisualMode==='qa')window.__LifeSimPrepBoardQA=id=>{
    const fixture=decorNodes.get(id);return fixture?prepBoardReceipt(pc,fixture):null;
  };
  if(furnitureVisualMode==='qa')window.__LifeSimFocusStorageGripQA=(id,yaw,pitch=25,distance=.85)=>{
    const action=getActor(game,id)?.action,receipt=storageReachPreview.receipt(id);
    if(action?.phase!=='using'||!receipt?.handle||![yaw,pitch,distance].every(Number.isFinite)||pitch<6||pitch>80||distance<.35||distance>3)return false;
    const fixture=decorNodes.get(action.targetInstanceId),frame=meshyFurniture.fixtureContactFrame(fixture)?.handles.find(h=>h.id===receipt.handle);
    if(!frame?.point?.every(Number.isFinite))return false;
    const [x,y,z]=frame.point;cameraFocus=null;setView({centerX:x,centerY:y,centerZ:z,yaw,pitch,distance});return true;
  };
  if(furnitureVisualMode==='qa')window.__LifeSimFocusKnifeQA=(yaw)=>{
    const grip=window.__PrepLiveContact?.()?.grip;
    if(!grip?.handleWorld?.every(Number.isFinite))return false;
    const [x,y,z]=grip.handleWorld;
    cameraFocus=null;setView({centerX:x,centerY:y,centerZ:z,yaw,pitch:25,distance:.85});
    return true;
  };
  let tapCueTimeout=null;
  const confirmWorldTap=pos=>{
    const cue=$('world-tap-cue');
    const rect=canvas.getBoundingClientRect();
    cue.style.left=(pos.x-rect.left)+'px';
    cue.style.top=(pos.y-rect.top)+'px';
    cue.hidden=false;
    clearTimeout(tapCueTimeout);
    tapCueTimeout=setTimeout(()=>{cue.hidden=true;},450);
  };
  const endPointer=event=>{
    if(studioSuspended)return;
    viewportHealth.markInput(performance.now());
    if(outdoorMode){
      if(outdoorDrag?.pointerId===event.pointerId){
        const drag=outdoorDrag;outdoorDrag=null;
        if(poolMode()){
          if(['paint','erase'].includes(poolTool()))previewPoolTilesOn(drag.from,drag.to);
          else previewPoolFixtureOn(drag.to);
        }else if(outdoorCategory==='ground')
          previewOutdoorSelection(drag.from,drag.to,$('outdoor-ground-kind').value);
        else previewOutdoorObject(outdoorPose);
      }else cameraGesture.end(gesturePoint(event),performance.now());
      return; // Editor touch never creates a free-walk command.
    }
    if(buildMode&&endBuildDrag(event))return;
    if(buildMode){cameraGesture.end(gesturePoint(event),performance.now());return;}
    if(furnishMode&&endEditorDrag(event))return;
    if(furnishMode&&holdGesture.pointerId===event.pointerId)
      cancelPendingGrab();
    const pos=cameraGesture.end(gesturePoint(event),performance.now());
    const hadOptionalMenu=selected!==null||socialContextVisible||!groundWalkPanel.hidden;
    shopSwipeRawPose=null; // next gesture starts from last snapped object pose
    ownedSwipeRawPose=null;
    if(!pos||dialogueNeedsDecision(game)||world03MapPause||world03VisualFault)return;
    if(neighborhoodScene&&!buildMode&&!furnishMode&&!outdoorMode&&!residentAtHome(game,activeHudResident())){openWorld03Map(cityDestinationAt(pos));return;}
    if(furnishMode){
      if(shopOpen&&shopPlacing&&shopSelected){
        const floor=editorFloorAt(pos);
        if(floor){
          shopPose=supportDraftAt(pos,shopPose?.yaw??0,{x:snapFurnitureCoordinate(floor.x),z:snapFurnitureCoordinate(floor.z),
            yaw:shopPose?.yaw??0});
          shopSwipeRawPose=null;shopManualPose=true;renderMarket();
        }else editorFeedback('Коснись поверхности пола для размещения',true);
        return;
      }
      if(ownedPlacement){
        const floor=editorFloorAt(pos);
        if(floor){
          ownedPlacement.pose=supportDraftAt(pos,ownedPlacement.pose.yaw,{x:snapFurnitureCoordinate(floor.x),
            z:snapFurnitureCoordinate(floor.z),yaw:ownedPlacement.pose.yaw});
          renderOwnedPlacement();
        }else editorFeedback('Коснись пола или нажми «Найти место»',true);
        return;
      }
      if(warehouseOpen)setEditorView('edit');
      chooseFurniture(editorFurnitureAt(pos));return;
    }
    closeGroundWalkMenu();
    const target=worldTargetAt(pos);
    // A tap accepted by the gesture classifier retires the previous optional
    // context before dispatching a new 3D target (resident, object, outdoors).
    // Never run this on pointerdown/swipe or while a required modal is open.
    if(hadOptionalMenu){closeSocialContext();select(null);}
    if(target)confirmWorldTap(pos);
    if(target?.kind==='resident'){
      if(!independentRuntime()&&HOUSEHOLD_IDS.includes(activeHudResident())&&HOUSEHOLD_IDS.includes(target.id))openSocialContext(pos);
      else openRelationshipCard(target.id);
    }
    else if(target?.kind==='artwork'){
      closeSocialContext();select(null);
      if(independentRuntime()){
        if(sceneActor(target.work.ownerId)){chooseHudResident(target.work.ownerId,{focus:false});casDetailsOpenId=target.work.ownerId;renderCasDetails(true);}
        else toast('Владелец картины не проживает в этом доме');
        return;
      }
      mindInspectResident=target.work.ownerId;renderMindIdentity();
      $('mind-panel').hidden=false;
      $('mind-toggle').setAttribute('aria-expanded','true');
      setMindTab('skills');
      toast('Картина · открыть инвентарь, повесить или продать во вкладке «Навыки»');
    }
    else if(target?.kind==='object')select(target.id,target.instanceId);
    else if(target?.kind==='outdoor'){
      closeSocialContext();select(null);
      openOutdoorActionMenu(pos,target);
    }else if(target?.kind==='pool-fixture'){
      closeSocialContext();select(null);
      openPoolActionMenu(pos,target.poolId,{
        fixtureId:target.fixtureId,kind:target.id
      });
    }
    else{
      closeSocialContext();select(null);
      if(dismissOnCanvasTap({tap:true,target:'empty',modal:false,
        editing:false,menuOpen:hadOptionalMenu}))return;
      const {near,far}=furnitureRay(pos);
      const ground=lotRaySurface(near,far,game.world);
      if(!ground){const lotId=cityDestinationAt(pos);if(lotId)openWorld03Map(lotId);return;} // Off-lot taps open the authored map, never teleport.
      openGroundWalkMenu(pos,ground);
    }
  };
  window.addEventListener('pointerup',endPointer);
  window.addEventListener('pointercancel',event=>{
    viewportHealth.markInput(performance.now());
    closeGroundWalkMenu();
    if(outdoorDrag?.pointerId===event.pointerId)clearOutdoorPending(true);
    if(buildDrag?.pointerId===event.pointerId){buildDrag=null;buildGhost.enabled=false;}
    if(holdGesture.pointerId===event.pointerId)cancelPendingGrab();
    if(editDrag?.pointerId===event.pointerId){
      cancelEditorDrag();holdGesture.cancel();
    }
    cameraGesture.end(gesturePoint(event),performance.now(),{cancel:true});
    shopSwipeRawPose=null;
    if(!parcel&&ownedPlacement)cancelOwnedPlacement(false);
  });
  window.addEventListener('blur',()=>{
    cancelPendingGrab();viewportHealth.markInput(performance.now());closeGroundWalkMenu();
    if(outdoorMode&&!parcel)clearOutdoorPending(true);
    buildDrag=null;buildGhost.enabled=false;cancelEditorDrag();cameraGesture.clear();shopSwipeRawPose=null;
    if(!parcel&&ownedPlacement)cancelOwnedPlacement(false);
  });
  // Safari may suspend a background tab without a matching pointerup/blur.
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden)viewportHealth.resume(performance.now());
    if(document.hidden){
      closeGroundWalkMenu();
      if(outdoorMode&&!parcel)clearOutdoorPending(true);
      buildDrag=null;buildGhost.enabled=false;
      cancelPendingGrab();cancelEditorDrag();cameraGesture.clear();shopSwipeRawPose=null;
      if(!parcel&&ownedPlacement)cancelOwnedPlacement(false);
    }
  });
  canvas.addEventListener('lostpointercapture',event=>{
    if(buildDrag?.pointerId===event.pointerId){buildDrag=null;buildGhost.enabled=false;}
    if(holdGesture.pointerId===event.pointerId)cancelPendingGrab();
    if(editDrag?.pointerId===event.pointerId){
      cancelEditorDrag();holdGesture.cancel();
    }
    cameraGesture.end(gesturePoint(event),performance.now(),{cancel:true});
    shopSwipeRawPose=null;
  });
  // Use a dedicated gesture session so UI taps and legacy holds cannot
  // confirm or move a parcel draft. All edits happen on classified tap-up.
  const parcelGesture=createCameraGestureSession();
  canvas.addEventListener('pointerdown',event=>{
    if(!parcel||(event.pointerType==='mouse'&&event.button!==0))return;
    event.stopImmediatePropagation();event.preventDefault();cameraFocus=null;
    viewportHealth.markInput(performance.now());
    try{canvas.setPointerCapture(event.pointerId);}catch{}
    parcelGesture.begin(gesturePoint(event),performance.now());
  },true);
  window.addEventListener('pointermove',event=>{
    if(!parcel||!parcelGesture.count())return;
    event.stopImmediatePropagation();
    const result=parcelGesture.move(gesturePoint(event),view,canvas.clientHeight,{oneFinger:'pan'});
    if(result.changed)setView(parcel.plan?{...result.view,yaw:0,pitch:89.9}:result.view);
  },true);
  window.addEventListener('pointerup',event=>{
    if(!parcel||!parcelGesture.count())return;
    event.stopImmediatePropagation();
    const pos=parcelGesture.end(gesturePoint(event),performance.now());
    if(pos)parcelTap(pos);
  },true);
  const cancelParcelGesture=event=>{
    if(parcel)parcelGesture.end(gesturePoint(event),performance.now(),{cancel:true});
  };
  canvas.addEventListener('lostpointercapture',cancelParcelGesture);
  window.addEventListener('pointercancel',cancelParcelGesture,true);
  window.addEventListener('blur',()=>parcelGesture.clear());
  document.addEventListener('visibilitychange',()=>{if(document.hidden)parcelGesture.clear();});
  canvas.addEventListener('wheel',event=>{
    if(studioSuspended)return;
    cameraFocus=null;event.preventDefault();
    setView(wheelCamera(view,event.deltaY));
  },{passive:false});
  canvas.addEventListener('contextmenu',event=>event.preventDefault());

  let accumulator=0, uiTimer=0, autosaveTime=0;
  const approach = (a,b,rate,dt) => a+(b-a)*(1-Math.exp(-rate*dt));
  const approachAngle=(a,b,rate,dt)=>a+((((b-a+540)%360)+360)%360-180)*(1-Math.exp(-rate*dt));
  let vegetationTimer=0;
  app.on('update',dt=>{
    if(studioSuspended||graphicsRestartRequired)return;
    presentedDishes.clear();
    for(const entry of carryArms.values())entry.solver.release();
    storageReachPreview.beginFrame();
    const trace=bootReadyToSave&&casFigures.size>0&&!document.hidden&&!buildMode&&!furnishMode&&!outdoorMode;
    const perf=trace?{start:performance.now(),cas:0,simulation:0,quilt:0,quanta:0,quiltUpdates:0}:null;
    sleepPerfFrame=perf;
    if(!trace)sleepPerf.discontinuity();
    vegetationTimer+=dt;if(vegetationTimer>=.25){vegetationTimer=0;vegetation.update(camera.getPosition());}
    viewportHealth.markUpdate(performance.now());
    const rawDt=dt;
    dt=Math.min(dt,.06);
    const casStart=perf?performance.now():0;
    syncCasFigures(dt,rawDt);
    if(perf)perf.cas=performance.now()-casStart;
    if(cameraFocus){
      if(buildMode||furnishMode||outdoorMode||parcel||cameraGesture.count()||
        dialogueNeedsDecision(game)||residentAwayAtWork(game,cameraFocus.id))cameraFocus=null;
      else{
        const actor=getActor(game,cameraFocus.id);
        if(!Number.isFinite(actor?.position?.x)||!Number.isFinite(actor?.position?.z))
          cameraFocus=null;
        else{
          // Rendered location differs from the path endpoint while asleep,
          // seated, swimming or in an authored physical action pose.
          const rig=cameraFocus.id==='alex'?avatar:cameraFocus.id==='mira'?miraAvatar:casFigures.get(cameraFocus.id);
          const rendered=rig?.getPosition?.();
          const target=Number.isFinite(rendered?.x)&&Number.isFinite(rendered?.z)
            ?rendered:residentRenderPoint(game,cameraFocus.id,actor.position);
          const next=stepCameraFocus(view,target,dt);
          // Explicit recovery restores useful scale; the established portrait
          // double-tap remains center-only and preserves the player's zoom.
          if(cameraFocus.revealDistance!==null){
            const w=1-Math.exp(-4.8*dt);
            next.distance=view.distance+(cameraFocus.revealDistance-view.distance)*w;
          }
          setView(next);
          cameraFocus.remaining-=dt;
          if(cameraFocus.remaining<=0)cameraFocus=null;
        }
      }
    }
    // Cosmetic 0.3s phone raise/reveal; never affects animation controller or clock.
    for(const [id,phone] of Object.entries(phoneMeshes))if(phone.enabled&&phoneReveal[id]<1){
      phoneReveal[id]=Math.min(1,phoneReveal[id]+dt*3.8);
      const eased=1-Math.pow(1-phoneReveal[id],3);
      phone.setLocalScale(eased,eased,eased);
    }
    // Reset / reload may replace construction object; rebuild only when identity changes.
    syncConstructionRender();
    // Visual auto-opening is deliberately non-physical: doorway clearance is
    // controlled only by ConstructionWorld, so pause/reload cannot trap a sim.
    const sceneOccupants=residentSceneOccupants(game);
    for(const door of automaticDoors){
      const nearby=!buildMode&&sceneOccupants.some(pos=>Math.hypot(pos.x-door.x,pos.z-door.z)<1.72);
      door.rotation+=(Number(nearby)-door.rotation)*Math.min(1,dt*5.5);
      door.pivot.setLocalEulerAngles(0,door.sign*76*door.rotation,0);
    }
    // Mandatory dialogue decisions freeze clock/needs/autonomy/animation
    // without altering the player's saved manual pause preference.
    shiftSummary.flush();
    const active=saveWriteLease&&bootReadyToSave&&!portablePreviewPaused&&!restoreReloadPending&&!v1WriteUncertain&&(!mobR4QA||!saveStorageLocked)&&!game.paused&&!casCreation?.isOpen()&&!casStartupPending&&!furnishMode&&!dialogueNeedsDecision(game)&&
      !careerPhone.interviewNeedsDecision()&&!shiftSummary.isOpen()&&!boundWriteUncertain&&!document.hidden;
    const frameActive=active&&!buildMode&&!outdoorMode&&!world03MapPause&&!world03VisualFault;
    const sharedSound=frameActive&&(livePairedHobby(game)||liveAddressedPairedHobby(game))?.choiceId==='music'?'music.calm':null;
    musicAudio.update(audibleMusicStyle(residentIdsForSimulation(game).map(id=>getActor(game,id)),{
      paused:!frameActive,hidden:document.hidden,editing:furnishMode||buildMode||outdoorMode})||sharedSound);
    const animDt=active&&!world03MapPause&&!world03VisualFault?dt:0;
    const frameAnimDt=buildMode||outdoorMode?0:animDt;
    const legacyCareFrameStart=game.minutes;
    const simStart=perf?performance.now():0;
    if(frameActive){
      accumulator+=dt;
      // Fixed timestep: simulation speed cannot depend on rendering FPS.
      // Keep a single .30-minute simulation quantum at both speeds. Each
      // quantum resamples the household, so waking/returning stops x3
      // before the next quantum, even during a long rendering frame.
      while(accumulator>=.10/3){
        if(dialogueNeedsDecision(game)||careerPhone.interviewNeedsDecision()||shiftSummary.isOpen()||world03MapPause||world03VisualFault||saveStorageLocked){
          accumulator=0;break;
        }
        const speed=householdSpeed.read(game);
        const quantumSeconds=.10/speed;
        if(accumulator<quantumSeconds)break;
        const beforeActors=activeResidentEntries(game).filter(([id])=>independentRuntime()||HOUSEHOLD_IDS.includes(id))
          .map(([id,actor])=>({id,action:actor.action,previous:actor.action?.id,event:actor.event,
            label:showerActionLabel(actor.action)||(actor.action?.activityId
              ?getActivityDefinition(HOBBY_ACTIVITIES,actor.action.activityId)?.label:null)}));
        const mirrorCompletion=beforeActors.filter(row=>row.action?.id==='mirror'&&row.action.phase==='using')
          .map(row=>[row.id,row.action]);
        const sharedBefore=game.socialAction?.shared?game.socialAction.initiator:null;
        const branchBefore=game.socialAction?.branchAction?.id||null;
        const socialBefore=game.socialAction?.conversation||
          game.socialAction?.shared||game.socialAction?.branchAction
          ?null:game.socialAction?.kind;
        const priorCalendarMinute=game.minutes;
        const priorHerbStock=game.kitchen?.pantry?.herbs??0;
        const priorGardenCredits=game.shop.credits;
        const priorDeliveries=game.kitchen?.deliveries?.length||0;
        const priorRecurringTasks=game.recurringTasks,priorAspirations=game.lifeAspirations,priorBiography=game.lifeBiography,priorStories=game.lifeStories,priorChains=game.lifeChains;
        automaticMealReceipts.length=0;
        if(perf)perf.quanta++;
        const careerEvents=advanceWorld03Quantum(automaticMealReceipts);
        if(careerEvents===null){accumulator=0;break;}
        for(const id of automaticMealReceipts){
          // Successful storage is already a completed step, not a new idle
          // episode. Skip only the repeated real-time wait, not Utility or FIFO.
          mealHandoffPending.add(id);
        }
        if((game.recurringTasks!==priorRecurringTasks||game.lifeAspirations!==priorAspirations||game.lifeBiography!==priorBiography||game.lifeStories!==priorStories||game.lifeChains!==priorChains)&&!careerEvents.length)save(true);
        if(priorDeliveries>(game.kitchen?.deliveries?.length||0)){
          // A paid order moved into the same physical fridge as cooked meals.
          save(true);careerPhone.refresh();
          if(selected==='fridge')select('fridge');
          toast('🛵 Заказ доставлен! Готовая порция в холодильнике');
        }
        if(gardenStageSignature!==currentGardenStageSignature())
          renderOutdoorFeatures();
        // Crop + replant wallet, plot watermark and pantry must persist together
        // immediately after actual physical completion (same rule as salary).
        if(priorHerbStock!==(game.kitchen?.pantry?.herbs??0)||
          (beforeActors.some(row=>row.previous==='garden')&&
            priorGardenCredits!==game.shop.credits)){
          save(true);updateFamilyBalance();
        }
        // Persistent shift state, credited money and receipts must share one
        // localStorage snapshot; never wait for the eight-second autosave.
        if(careerEvents.length){
          save(true);updateFamilyBalance();
          updateCareerHud();refreshIncidentNotifications();
          careerPhone.refresh();
          shiftSummary.enqueue(careerEvents);
          const incidentEvent=careerEvents.find(entry=>
            entry.type==='incident'&&pendingWorkIncident(game,entry.residentId));
          if(incidentEvent)
            toast('💼 '+incidentEvent.text,{incidentResidentId:incidentEvent.residentId});
          else {
            const otherEvents=careerEvents.filter(entry=>entry.type!=='salary'&&entry.type!=='missed');
            if(otherEvents.length===1)
              toast((otherEvents[0].type?.startsWith('bill')?'🧾 ':'💼 ')+otherEvents[0].text);
            else if(otherEvents.length)toast('💼 '+otherEvents.map(entry=>entry.text).join(' · '));
          }
        }
        const dueReminders=consumeCalendarReminders(game.calendar,priorCalendarMinute,game.minutes,game);
        if(dueReminders.messages.length){
          game.calendar=dueReminders.calendar;save(true);
          const due=dueReminders.messages;
          if(due.length===1)
            toast('📅 '+due[0].title+' · '+(due[0].offset===0?'сейчас':'напоминание'));
          else
            toast('📅 '+due.length+' напоминания: '+due.slice(0,2).map(item=>item.title).join(' · ')+
              (due.length>2?' · ещё '+(due.length-2):''));
        }
        // Garden completion feedback uses canonical settlement receipt, never a tap or cancellation.
        for(const {id,previous,event:oldEvent} of beforeActors){
          const actor=sceneActor(id);if(!actor)continue;
          if(previous==='garden'&&actor.action?.id!=='garden'&&actor.event!==oldEvent&&
            /^(Полил|Осмотрел|Полюбовался|Поговорил)/.test(actor.event))
            toast(getActorName(id)+': '+actor.event);
        }
        // A completed job frees its own resident; planned commands start only
        // after both participant states and render transition guards allow it.
        for(const [id,action] of mirrorCompletion){
          const actor=getActor(game,id);
          if(!actor.action&&action.elapsed>=actionDuration(action)&&
            (actor.event===mirrorActionLabel(action)+' — готово'||
             (action.mirrorPractice===true&&actor.event.startsWith('Речь отрепетирована · харизма +'))))
            toast(getActorName(id)+': '+actor.event);
        }
        dispatchPlannedActions();
        for(const {id,previous,label} of beforeActors){
          const actor=sceneActor(id);
          if(actor&&previous&&!['garden','mirror'].includes(previous)&&!actor.action)
            toast((residentDisplayName(game,id)||getActorName(id))+': завершено · '+(label||ACTIONS[previous]?.label||'прогулку').toLowerCase());
        }
        if(socialBefore && !game.socialAction)toast(socialBefore==='talk'?'Жители поговорили ♡':'Жители поспорили ⚡');
      if(sharedBefore&&!game.socialAction)
        toast(getActor(game,sharedBefore).event);
      if(branchBefore&&!game.socialAction)
        toast('Завершено: '+BRANCH_ACTIONS[branchBefore].label);
        recordCasTravel(quantumSeconds);
        for(const id of HOUSEHOLD_IDS){
          const pair=game.additionalSocial;
          if(independentRuntime()||pair?.initiator===id||pair?.partner===id)
            dryWalk[id].record(residentRenderPoint(game,id),legacyWalkRequested(id,getActor(game,id)?.action),quantumSeconds);
        }
        accumulator-=quantumSeconds;
        householdSpeed.read(game);
        if(shiftSummary.isOpen()){accumulator=0;break;}
      }
      if(perf)perf.simulation=performance.now()-simStart;
      if(!independentRuntime()){
      // On cancellation, finish closing before the former fridge user departs.
      for(const residentId of HOUSEHOLD_IDS){
        const a=getActor(game,residentId);
        const stillUsing=(a.action?.id==='fridge'||
      (a.action?.id==='dining'&&a.action.diningStage==='taking')||
      (a.action?.id==='grill'&&a.action.grillStage==='storing'))&&
      a.action.phase==='using';
        if(fridgeWasUsing[residentId]&&!stillUsing&&fridgeOpen>.015)fridgeLeaving[residentId]=true;
        if(fridgeLeaving[residentId]&&fridgeOpen<=.015)fridgeLeaving[residentId]=false;
        fridgeWasUsing[residentId]=Boolean(stillUsing);
      }
      const legacyCareMinutes=Math.max(0,game.minutes-legacyCareFrameStart);
      // Run two independent route followers with one shared room and item reservation.
      for(const residentId of HOUSEHOLD_IDS){
        const resident=getActor(game,residentId),careGuard=legacyCareGuards[residentId];
        if(!isLegacyCareWalk(resident.action)){resetWalkGuard(careGuard);legacyCareOverflow.delete(residentId);}
        // Career return has priority over stale visual exit gates. A worker
        // may depart while a non-action seat/shower/door transition still owns
        // the scene; its old transient controller must not trap the worker in
        // "returning" and indirectly block the partner's social FIFO/autonomy.
        // This is the same immediate home reentry as before, with no extra tick,
        // salary, need reward, or persistent save field.
        const work=game.careerSystem?.byResident?.[residentId]?.currentShift;
        if(work?.phase==='returning'){
          resident.position=nearestWalkable({x:-.65,z:3.45},game.world);
          if(finishCareerReturn(game,residentId)){
            sofaStates[residentId]=createSofaTransition();
            bedStates[residentId]=createBedTransition();
            showerStates[residentId]=createShowerTransition();
            toiletStates[residentId]=createToiletTransition();
            fridgeLeaving[residentId]=false;
            fridgeWasUsing[residentId]=false;
            paths[residentId]={points:null,index:0,id:null};
            restartAutonomyWait(residentId);
            save(true);updateCareerHud();
            toast(getActorName(residentId)+' вернулся домой');
          }
          continue;
        }
        // For ordinary household travel the exit animation remains a hard
        // gate, including on the other resident's independent route.
        if(sofaStates[residentId].progress>0||bedStates[residentId].progress>0||
          showerStates[residentId].active||toiletStates[residentId].active||
          fridgeLeaving[residentId])continue;
        // Career travel uses the SAME pathfinder and same walking animation
        // as household actions. No imaginary second scene or game timer.
        if(work?.phase==='departing'){
          const goal=nearestWalkable({x:-.65,z:3.45},game.world);
          const routeId='career-exit:'+work.id;
          let route=paths[residentId];
          if(route.id!==routeId||!route.points){
            const points=findPath(resident.position,goal,game.world);
            route=paths[residentId]={points:points||[],index:0,id:routeId};
          }
          const speed=householdSpeed.read(game);
          let remaining=dt*1.65*speed,hops=0;
          while(route.index<route.points.length&&remaining>0&&hops++<12){
            const next=route.points[route.index];
            const dx=next.x-resident.position.x,dz=next.z-resident.position.z;
            const distance=Math.hypot(dx,dz);
            if(distance<.0001){route.index++;continue;}
            const heading=Math.atan2(dx,dz)*180/Math.PI;
            if(residentId==='alex')facing=heading;else miraFacing=heading;
            const step=Math.min(distance,remaining);
            const candidate={x:resident.position.x+dx/distance*step,
              z:resident.position.z+dz/distance*step};
            if(!residentSegmentClear(game,residentId,resident.position,candidate,
              {additionalOnly:true}))break;
            dryWalk[residentId].recordHop(residentRenderPoint(game,residentId,resident.position),
              residentRenderPoint(game,residentId,candidate),step/(1.65*speed));
            resident.position.x+=dx/distance*step;
            resident.position.z+=dz/distance*step;
            remaining-=step;
            if(distance-step<.0001){resident.position={...next};route.index++;}
          }
          if(route.index>=route.points.length){
            const fallback=route.points.length===0;
            if(arriveCareerPortal(game,residentId,game.minutes)){
              paths[residentId]={points:null,index:0,id:null};
              save(true);updateCareerHud();
              toast(getActorName(residentId)+(fallback?' отправился на работу (путь недоступен)':
                ' вышел через вход и отправился на работу'));
            }
          }
          continue;
        }
        if(work?.phase==='working'||work?.phase==='waiting')continue;
        const socialWalking=Boolean(socialWalkingFor(residentId));
        const pairedPlan=socialWalking
          ?game.socialAction?.shared?.tvPlan||game.socialAction?.shared?.pairPlan:null;
        const eveningStage=socialWalking
          ?game.socialAction?.eveningSofa||game.socialAction?.eveningStage:null;
        const socialGoal=pairedPlan?.places?.[residentId]||
          (eveningStage&&game.socialAction.partner===residentId
          ?eveningStage.partner:game.socialAction?.target);
        // A stage guest or TV viewer at their spot waits for their partner.
        const atStage=socialWalking&&(eveningStage||pairedPlan)&&
          Math.hypot(resident.position.x-socialGoal.x,
            resident.position.z-socialGoal.z)<.075;
        const jobId=socialWalking&&!atStage?'social:'+game.socialAction.kind:
          resident.action?.phase==='walking'
            ?(resident.action.id==='hobby'?readingRouteId(resident.action):resident.action.id)
            :null;
        if(jobId){
          const recoverable=!socialWalking&&isLegacyCareWalk(resident.action);
          if(recoverable&&!walkingRetryAllowed(careGuard,resident.action,game.minutes))continue;
          let p=paths[residentId];
          if(p.id!==jobId || !p.points){
            const available=socialWalking
              ? findPath(resident.position,socialGoal,game.world)
              : (buildRoute(jobId,residentId,resident.action?.targetInstanceId,
                  resident.action?.watchSeatInstanceId)?paths[residentId].points:null);
            if(!available){
              if(socialWalking)cancelSocial(game);
              else if(!recoverable){resident.action=null;resident.activitySession=null;resident.event='Путь недоступен';}
              paths[residentId]={points:null,index:0,id:null};
            } else if(socialWalking){
              paths[residentId]={points:available,index:0,id:jobId};
            }
            p=paths[residentId];
          }
          if(p.points && (socialWalking?game.socialAction?.phase==='walking':resident.action?.phase==='walking')){
            const pace=socialWalking?1.65:mealRouteMetersPerSecond(resident.action),speed=householdSpeed.read(game);
            let remaining=dt*pace*speed,hops=0;
            while(remaining>0 && p.index<p.points.length && hops++<12){
              const next=p.points[p.index];
              const dx=next.x-resident.position.x,dz=next.z-resident.position.z;
              const dist=Math.hypot(dx,dz);
              if(dist<.0001){p.index++;continue;}
              if(residentId==='alex')facing=Math.atan2(dx,dz)*180/Math.PI;
              else miraFacing=Math.atan2(dx,dz)*180/Math.PI;
              const step=Math.min(dist,remaining);
              const candidate={x:resident.position.x+dx/dist*step,
                z:resident.position.z+dz/dist*step};
              if(!residentSegmentClear(game,residentId,resident.position,candidate,
                {additionalOnly:jobId!=='swim'})){
                if(jobId==='swim'&&game.minutes>=(p.retryAt??0)){
                  p.blockedSince??=game.minutes;
                  p.retryAt=game.minutes+2;
                  const goal=resident.action.dryApproach;
                  const route=findPath(resident.position,goal,game.world,
                    (a,b)=>residentSegmentClear(game,residentId,a,b));
                  if(route){p.points=route;p.index=0;}
                  else if(game.minutes-p.blockedSince>=SWIM_MAX_WAIT_MINUTES)
                    resident.action.exitRequested='unreachable-route';
                }
                break;
              }
              if(jobId==='swim')delete p.blockedSince;
              dryWalk[residentId].recordHop(residentRenderPoint(game,residentId,resident.position),
                residentRenderPoint(game,residentId,candidate),step/(pace*speed));
              resident.position.x+=dx/dist*step;resident.position.z+=dz/dist*step;
              remaining-=step;
              if(dist-step<.0001){resident.position.x=next.x;resident.position.z=next.z;p.index++;}
            }
            if(recoverable&&p.index>=p.points.length&&!legacyCareArrivalClear(game,residentId,resident,
              destination(jobId,residentId,resident.action?.targetInstanceId,resident.action?.watchSeatInstanceId))){
              // A moving peer or changed target can invalidate the final snap.
              p=paths[residentId]={points:null,index:0,id:null};
            }
            if(p.points&&p.index>=p.points.length){
              resident.position=socialWalking?{...socialGoal}:
                destination(jobId,residentId,resident.action?.targetInstanceId,
                   resident.action?.watchSeatInstanceId);
              if(!socialWalking&&resident.action?.id==='move'){
                resident.action=null;resident.event='Пришёл в выбранное место';
                paths[residentId]={points:null,index:0,id:null};
                restartAutonomyWait(residentId);save(true);continue;
              }
              if(socialWalking){
                if(pairedPlan){
                  const ready=HOUSEHOLD_IDS.every(id=>{
                    const goal=pairedPlan.places[id],pos=getActor(game,id).position;
                    return Math.hypot(pos.x-goal.x,pos.z-goal.z)<.06;
                  });
                  if(ready)arriveSocial(game); // partner decides only after both arrive
                  paths[residentId]={points:null,index:0,id:null};
                  continue;
                }
                const partnerId=residentId==='alex'?'mira':'alex';
                const partnerExiting=sofaStates[partnerId].progress>0||
                  bedStates[partnerId].progress>0||
                  showerStates[partnerId].active||toiletStates[partnerId].active||
                  fridgeLeaving[partnerId];
                // Consent is requested once, only after both partners have
                // actually arrived at their opposite table staging positions.
                const staged=game.socialAction?.eveningSofa||
                  game.socialAction?.eveningStage;
                const otherGoal=staged
                  ?game.socialAction.initiator===partnerId?staged.actor:staged.partner
                  :null;
                const otherHere=!otherGoal||
                  Math.hypot(getActor(game,partnerId).position.x-otherGoal.x,
                    getActor(game,partnerId).position.z-otherGoal.z)<.075;
                if(partnerExiting||!otherHere){
                  paths[residentId]={points:[{...socialGoal}],index:0,id:jobId};
                  continue;
                }
                arriveSocial(game);
              }else if(resident.action?.id==='hobby'&&
                readingRouteId(resident.action))arriveReadingJourney(resident.action);
              else if(resident.action?.id==='cook'){
                if(resident.action.cookStage==='toFridge'){
                  arrive(resident);resident.action.cookStage='taking';
                }else if(resident.action.cookStage==='toPrep'){
                  arrive(resident);resident.action.cookStage='preparing';
                }else if(resident.action.cookStage==='toStove'){
                  arrive(resident);resident.action.cookStage='cooking';
                }else if(resident.action.cookStage==='toFridgeStore'){
                  arrive(resident);resident.action.cookStage='storing';
                }
              }else if(resident.action?.id==='grill'){
                arrive(resident);
                resident.action.grillStage=resident.action.grillStage==='toFridgeStore'
                  ?'storing':'cooking';
              }else if(resident.action?.id==='dining'){
                if(resident.action.diningStage==='toFridge'){
                  arrive(resident);resident.action.diningStage='taking';
                }else if(resident.action.diningStage==='toSeat'){
                  arrive(resident);resident.action.diningStage='eating';
                }
              }else if(resident.action?.id==='swim')arrivePoolApproach(game,residentId);
              else arrive(resident);
              paths[residentId]={points:null,index:0,id:null};
            }
          }
          if(recoverable){
            const goal=resident.action?destination(jobId,residentId,resident.action.targetInstanceId,resident.action.watchSeatInstanceId):null;
            const recovery=recoverLegacyCareWalk(game,residentId,resident,careGuard,goal,legacyCareMinutes,
              {routeValid:Boolean(p.points)});
            if(recovery.status==='rerouted')paths[residentId]={points:recovery.points,index:0,id:jobId};
            if(recovery.status==='parked'||recovery.status==='cancelled'){
              paths[residentId]={points:null,index:0,id:null};restartAutonomyWait(residentId);
              legacyCareOverflow.delete(residentId);
              const notice=getActorName(residentId)+': '+resident.event;
              $('queue-feedback').textContent=notice;
              renderQueuePanel(true);save(true);toast(notice);
            }else if(recovery.status==='retained'&&!legacyCareOverflow.has(residentId)){
              legacyCareOverflow.add(residentId);
              const notice=getActorName(residentId)+': маршрут заблокирован. Освободи место в «Отложено» или отмени действие.';
              $('queue-feedback').textContent=notice;toast(notice);
            }
          }
        }
      }
      // A restored date can have two zero-step routes: check both real
      // positions and stand-up guards once rather than waiting indefinitely.
      const waitingStage=game.socialAction?.phase==='walking'
        ?game.socialAction.eveningSofa||game.socialAction.eveningStage:null;
      if(waitingStage&&HOUSEHOLD_IDS.every(id=>{
        const resident=getActor(game,id);
        const goal=game.socialAction.initiator===id
          ?waitingStage.actor:waitingStage.partner;
        return Math.hypot(resident.position.x-goal.x,
          resident.position.z-goal.z)<.075&&
          sofaStates[id].progress===0&&bedStates[id].progress===0&&
          !showerStates[id].active&&!toiletStates[id].active&&
          !fridgeLeaving[id];
      }))arriveSocial(game);
      const pairedWaiting=game.socialAction?.phase==='walking'
        ?game.socialAction.shared?.tvPlan||game.socialAction.shared?.pairPlan:null;
      if(pairedWaiting&&HOUSEHOLD_IDS.every(id=>{
        const pos=getActor(game,id).position,goal=pairedWaiting.places[id];
        return Math.hypot(pos.x-goal.x,pos.z-goal.z)<.075&&
          sofaStates[id].progress===0&&bedStates[id].progress===0&&
          !showerStates[id].active&&!toiletStates[id].active&&!fridgeLeaving[id];
      }))arriveSocial(game);
      // QUEUE-RESCUE-R1: a social walk can otherwise retain the shared lock
      // forever while BOTH manual FIFOs and work departure wait for it.
      // Only a truly stationary walking phase is rescued, never a dialogue
      // awaiting a choice or a paused/ongoing physical social activity.
      const stranded=inspectSocialWalk(socialWalkGuard,game.socialAction,
        {alex:game.position,mira:game.otherSim.position},.30,{
          paused:game.paused,
          partnerAway:HOUSEHOLD_IDS.some(id=>residentUnavailableForHome(game,id))
        });
      if(stranded&&game.socialAction){
        const stalledSocial=game.socialAction;
        const candidate=recoverableSocialCommand(stalledSocial);
        const workCanceled=candidate&&socialCommandBlockedByWork(game,stalledSocial.initiator,candidate);
        const replay=workCanceled?null:candidate;
        const full=replay&&pendingActions(game.actionQueues,stalledSocial.initiator).length>=MAX_ACTION_QUEUE;
        const overflow=full&&blockedActions(game.actionQueues,stalledSocial.initiator).length>=MAX_BLOCKED_QUEUE;
        if(overflow){
          // A truly full active FIFO AND review tray has no safe, lossless
          // destination for the accepted manual invitation. Surface the
          // blockage instead of silently erasing the active commitment.
          const seq=game.actionQueues.nextSeq;
          if(lastRescueOverflowSeq!==seq){
            lastRescueOverflowSeq=seq;
            $('queue-feedback').textContent='Очередь и отложенные задания заполнены. Убери ненужное задание, чтобы освободить встречу.';
            toast('План заполнен · освободи место в очереди или отложенных');
          }
        }else{
          cancelSocial(game);
          for(const id of HOUSEHOLD_IDS){
            paths[id]={points:null,index:0,id:null};
            getActor(game,id).event='Встреча прервана: подход не завершён';
          }
          socialWalkGuard=newSocialWalkGuard();
          let restored=false;
          if(replay){
            const task=full
              ?parkInterruptedAction(game.actionQueues,stalledSocial.initiator,
                replay,'unreachable-route',game.minutes)
              :enqueueAction(game.actionQueues,stalledSocial.initiator,replay);
            if(task){
              restored=true;
              if(!full){
                // Give the scene time to settle before retrying the same path.
                routeRetryAt.set(task.seq,performance.now()+5000);
                routeFailures.set(task.seq,3);
              }
            }
          }
          restartAutonomyWait();
          const message=workCanceled?'Общение отменено: участник на работе или в дороге.' : replay
            ?restored
              ?full
                ?'Встреча зависла и сохранена в «Отложено»: очередь полна. Остальные действия доступны.'
                :'Встреча зависла при подходе и отложена в конец плана. Остальные действия сохранены.'
              :'Встреча прервана; восстановить задание не удалось. Проверь план.'
            :'Зависшая автоматическая встреча прервана. Персонажи снова могут действовать.';
          $('queue-feedback').textContent=message;
          renderQueuePanel(true);save(true);toast(message);
        }
      }
      // Real active-time wait is independent for each sim and unaffected by game speed.
      for(const residentId of HOUSEHOLD_IDS){
        const resident=getActor(game,residentId);
        if(game.socialAction||pendingActions(game.actionQueues,residentId).length){
          restartAutonomyWait(residentId);continue;
        }
        autonomyWaitSeconds[residentId]=advanceAutonomyWait(autonomyWaitSeconds[residentId],dt,resident);
        if(resident.action||!resident.autonomy.enabled)mealHandoffPending.delete(residentId);
        if(mealHandoffPending.has(residentId)&&game.minutes>=resident.autonomy.nextAt){
          mealHandoffPending.delete(residentId);
          autonomyWaitSeconds[residentId]=AUTONOMY_WAIT_SECONDS;
        }
        if(!resident.action && autonomyWaitSeconds[residentId]>=AUTONOMY_WAIT_SECONDS){
          let socialReason=null,careReason=null;
          const socialIdea=autonomousSocialChoice(game,residentId,code=>{socialReason=code;});
          const remember=code=>rememberAutonomyReason(game,residentId,resident.action,code);
          const startSoloHobby=hobby=>{
            if(!beginAction(hobby.actionId,true,residentId,false,hobby.targetInstanceId,
                hobby.activityId,hobby.contentId,null,null,false,false,
                hobby.paintMode??null,hobby.paintExpectedPrice??null))return false;
            remember(residentHobbyReason(resident,residentId,({hobby:'books',music:'music',paint:'drawing'})[hobby.actionId],game.minutes));
            toast(getActorName(residentId)+' самостоятельно решил(а): '+(getActivityDefinition(HOBBY_ACTIVITIES,hobby.activityId)?.label||ACTIONS[hobby.actionId].label).toLowerCase());
            save(true);
            return true;
          };
          const solo=preferredSoloHobbyBeforeTalk(game,residentId,socialIdea);
          if(solo&&startSoloHobby(solo))continue;
          if(socialIdea){
            const plan=typeof socialIdea==='string'?{kind:socialIdea}:socialIdea;
            const intent=plan.type==='shared'
              ?{type:'shared',mode:plan.mode,choiceId:plan.choiceId}
              :plan.type==='branch'
                ?{type:'branch',actionId:plan.actionId}
                :{type:'social',actionId:plan.kind};
            const willing=moodActionPolicy(resident,intent,{automatic:true}).willing;
            const started=willing&&(plan.type==='shared'
              ?beginSocial('talk',true,residentId,null,
                {mode:plan.mode,choiceId:plan.choiceId})
              :plan.type==='branch'
                ?beginSocial('talk',true,residentId,null,null,plan.actionId)
                :beginSocial(plan.kind,true,residentId));
            if(started){
              rememberAutonomyReason(game,residentId,game.socialAction,socialReason);
              const label=plan.type==='shared'
                ?LEISURE_CATALOG[plan.choiceId]?.label.toLowerCase()
                :plan.type==='branch'
                  ?BRANCH_ACTIONS[plan.actionId]?.label.toLowerCase()
                  :plan.kind==='argue'?'высказать недовольство':'пообщаться';
              toast(getActorName(residentId)+' решил(а): '+(label||'пообщаться'));
              continue;
            }
            // Busy routes need a retry cooldown; bad mood instead permits
            // ordinary self-care choice below without wasting this frame.
            if(willing)resident.autonomy.nextAt=game.minutes+15;
            restartAutonomyWait(residentId);
          }
          const idea=residentAutonomousChoice(game,residentId,code=>{careReason=code;});
          // LP09: advance a food sequence only by native admission, and
          // replan after each completed action. The existing snack is fallback.
          const meal=residentMealSequence(game,residentId,idea);
          if(meal&&beginAction(meal.actionId,true,residentId,false,meal.targetInstanceId,
              null,null,null,meal.recipeId)){
            remember(meal.reason||(meal.actionId==='cook'?'cook-meal':'ready-meal'));
            toast(getActorName(residentId)+(meal.actionId==='cook'?' готовит: ':' берёт готовое: ')+
              kitchenRecipe(meal.recipeId).label);
          }else if(idea && beginAction(idea,true,residentId)){
            remember(careReason);
            toast(getActorName(residentId)+' самостоятельно решил(а): '+ACTIONS[idea].label.toLowerCase());
          }else if(!idea&&!socialIdea){
            // LP08B: order discretionary domains by existing interests,
            // but let each native executor own admission and completion.
            tryResidentOptionalActivity(game,residentId,(domain,opportunity,memoryReason)=>{
              if(domain==='garden'){
                const started=beginGardenAction(residentId,opportunity.instanceId,'water',false,true);
                if(started){remember('garden');save(true);}
                return started;
              }
              if(domain==='pool'){
                const plan=beginPoolSwim(game,residentId,opportunity);
                if(!plan?.action)return false;
                plan.action.automatic=true;
                paths[residentId]={id:'swim',points:plan.landPath,index:0};
                recordResidentPoolStart(game,residentId);
                remember(memoryReason||'pool');
                restartAutonomyWait(residentId);save(true);
                return true;
              }
              return startSoloHobby(opportunity);
            });
          }
        }
      }
      } // Legacy-only physical walk, dispatch and autonomy.
    }
    // Read the actual active owners of the original visual assets. A remote
    // person keeps their saved state but owns no on-lot render/interaction.
    if(neighborhoodScene&&bootReadyToSave&&!world03VisualFault){
      const editing=buildMode||furnishMode||outdoorMode;
      if(cityEditing!==editing){cityEditing=editing;if(!editing)applyCityCameraBounds();}
      if(!editing&&!syncCityScene(selectedCityPlace())){fenceWorld03VisualFault('Местоположение сохранено. Перезагрузи игру для восстановления 3D.');return;}
      const actor=getActor(game,activeHudResident()),point=residentRenderPoint(game,activeHudResident());
      if(point&&cityFollow&&!editing&&!world03MapPause&&!cameraGesture.count()&&(actor?.action?.id==='travel'||!residentAtHome(game,activeHudResident()))){
        setView(stepCameraFocus(view,point,dt,6.5));
      }
      const label=actor?.place?.kind==='street'?'На улице':neighborhoodScene.projection.lots.find(l=>l.id===actor?.place?.lotId)?.name??'Участок';
      if($('menu-world03-place').textContent!==label)$('menu-world03-place').textContent=label;
      const head=game.actionQueues?.byResident?.[activeHudResident()]?.[0];
      $('menu-world03-stop').hidden=!(actor?.action?.id==='travel'||(game.actionQueues?.byResident?.[activeHudResident()]??[]).some(a=>a.type==='travel'));
      $('menu-world03-park').hidden=residentAtHome(game,activeHudResident())||!head||head.type==='travel';
    }
    const alexActor=sceneActor('alex'),miraActor=sceneActor('mira');
    const alexPresent=Boolean(alexActor)&&!residentAwayAtWork(game,'alex');
    const miraPresent=Boolean(miraActor)&&!residentAwayAtWork(game,'mira');
    for(const [id,actor,rig,visual,transform] of [
      ['alex',alexActor,alexRig,meshyAlex,display],['mira',miraActor,miraRig,meshyMira,miraDisplay]]){
      const present=Boolean(actor);
      if(legacyScenePresence[id]!==present){
        sofaStates[id]=initialLegacySofaState(id);bedStates[id]=createBedTransition();
        showerStates[id]=createShowerTransition();toiletStates[id]=createToiletTransition();
        animationStates[id]=createAnimationState();sofaVisualTargets[id]=null;bedVisualTargets[id]=null;
        benchVisualTargets[id]=null;romanticSofaSlots[id]=null;diningVisual[id]=null;
        fridgeLeaving[id]=false;fridgeWasUsing[id]=false;
        applyShowerAppearance(rig,false,false);visual.reset();
        if(present)Object.assign(transform,legacyRigPose(id));
        else{phoneMeshes[id].enabled=false;cookedCarry[id].tray.enabled=false;cookedCarry[id].food.enabled=false;}
        dryWalk[id].reset(present?transform:null);
        legacyScenePresence[id]=present;
      }
    }
    const alexAction=alexActor?.action??null,miraAction=miraActor?.action??null;
    const alexPosition=residentRenderPoint(game,'alex',alexActor?.position)??display,miraPosition=residentRenderPoint(game,'mira',miraActor?.position)??miraDisplay;
    const socialUsing=game.socialAction?.phase==='using';
    const dateSocial=game.socialAction;
    const dateAllowed=dateSocial?.branchAction?.id==='romance.evening'&&
      romanceAvailability(game.socialGraph,dateSocial.initiator,
        dateSocial.partner,'romance.evening',game.minutes).enabled;
    const eveningFrame=romanticEveningVignette(furnishMode?null:game.socialAction,
      game.world,{alex:alexPosition,mira:miraPosition},effectTime,
      {eligible:Boolean(dateAllowed)});
    const romanticSofa=romanticEveningSofaFrame(game.socialAction,game.world,
      {eligible:!furnishMode&&Boolean(dateAllowed)});
    const sofaDateFor=id=>romanticSofa.active&&
      (id===game.socialAction.initiator
        ?romanticSofa.actorSlot:romanticSofa.partnerSlot);
    // Both visible avatars follow the same consented hug timeline.
    // Simulation coordinates stay authoritative for movement and saves.
    const hugCandidate=hugMotion(game.socialAction);
    const hugTargets=hugCandidate.active
      ?hugPairTarget(alexPosition,miraPosition,hugCandidate.weight):null;
    const hugFrame=hugTargets?hugCandidate:{weight:0,progress:0,active:false};
    const kissCandidate=kissMotion(game.socialAction);
    const kissTargets=kissCandidate.active
      ?kissPairTarget(alexPosition,miraPosition,kissCandidate.weight):null;
    const kissFrame=kissTargets?kissCandidate:{weight:0,progress:0,active:false};
    // Only the consented adult R2 action can activate this opaque
    // fade-to-black. No explicit characters or anatomy are displayed.
    const privateFrame=intimacyFrame(physicalSocialView(game));
    intimacyVeil.classList.toggle('visible',privateFrame.active);
    intimacyVeil.setAttribute('aria-hidden',String(!privateFrame.active));
    $('intimacy-progress').textContent=privateFrame.active
      ?Math.round(privateFrame.progress*100)+'%':'';
    const kissAlexFrame={...kissFrame,initiator:game.socialAction?.initiator==='alex'};
    const kissMiraFrame={...kissFrame,initiator:game.socialAction?.initiator==='mira'};
    const pairTargets=hugTargets||kissTargets;
    const physicalFor=id=>physicalPairFrame(game,id);
    const legacyPhysicalPosition=id=>physicalFor(id)?.pose;
    const hugFor=id=>{
      const frame=physicalFor(id);if(!frame)return {active:false,weight:0};
      const peer=frame.frame.partnerId;
      return {...frame.frame,partnerAvatar:peer==='alex'?alexRig.avatar:peer==='mira'?miraRig.avatar:casFigures.get(peer)};
    };
    const legacyPairedTv=liveSharedTv(game),addressedPairedTv=liveAddressedTv(game);
    const pairedTv=legacyPairedTv||(addressedPairedTv?.places?.alex?addressedPairedTv:null);
    const miraPairedTv=legacyPairedTv||(addressedPairedTv?.places?.mira?addressedPairedTv:null);
    const pairedHobby=livePairedHobby(game);
    const pairedBooks=pairedHobby?.choiceId==='books';
    const pairedMusic=pairedHobby?.choiceId==='music';
    const using=alexAction?.phase==='using',
      useId=using?(alexAction.id==='dining'&&alexAction.diningStage==='taking'
        ?'fridge':alexAction.id==='cook'&&['taking','storing'].includes(alexAction.cookStage)
          ?'fridge':alexAction.id==='cook'&&alexAction.cookStage==='preparing'
            ?'prep':alexAction.id==='grill'&&alexAction.grillStage==='storing'
              ?'fridge':alexAction.id):pairedTv?'tv':pairedBooks?'hobby':pairedMusic?'music':null;
    const alexDining=useId==='dining'&&alexAction?.diningStage==='eating';
    const alexDiningVisual=alexDining?diningVisualFor('alex',alexAction):diningVisual.alex;
    const alexFridge=useId==='fridge'?fridgeActionFrame(alexAction,ACTIONS.fridge.duration):null;
    showerStates.alex=advanceShowerTransition(showerStates.alex,useId==='shower',
      alexAction?.elapsed||0,actionDuration(alexAction)||ACTIONS.shower.duration,frameAnimDt,
      inverseFurniturePose(game.world,'shower',display).yaw);
    const alexShower=showerStates.alex.frame?{...showerStates.alex.frame,
      pose:furniturePose(game.world,'shower',showerStates.alex.frame.pose)}:null;
    toiletStates.alex=advanceToiletTransition(toiletStates.alex,useId==='toilet',
      alexAction?.elapsed||0,actionDuration(alexAction)||ACTIONS.toilet.duration,frameAnimDt,
      inverseFurniturePose(game.world,'toilet',display).yaw);
    const alexToilet=toiletStates.alex.frame?{...toiletStates.alex.frame,
      pose:furniturePose(game.world,'toilet',toiletStates.alex.frame.pose)}:null;
    const alexReadingStage=readingStage(alexAction);
    const alexReadingSeated=readingIsSeated(alexAction);
    const alexRequested=legacyWalkRequested('alex',alexAction);
    const alexWatchSeat=useId==='tv'
      ?(pairedTv?.places?.alex?.seatId||alexAction?.watchSeatInstanceId):null;
    const alexDateSofa=romanticSofa.active;
    if(alexDateSofa){
      sofaVisualTargets.alex=romanticSofa.sofaId;
      romanticSofaSlots.alex=sofaDateFor('alex');
    }else if(useId==='sofa'||useId==='seat'||alexWatchSeat||alexReadingSeated||alexDining)
      sofaVisualTargets.alex=alexDining?alexAction.diningSeatInstanceId:
        alexReadingSeated?alexAction.readingSeatInstanceId:
        (alexWatchSeat||alexAction?.targetInstanceId)||null;
    if(useId==='bench'&&alexAction?.phase==='using')
      benchVisualTargets.alex=alexAction.targetInstanceId;
    if(alexDining&&alexAction?.targetInstanceId?.startsWith('out-'))
      benchVisualTargets.alex=alexAction.diningSeatInstanceId;
    sofaStates.alex=advanceSofaTransition(sofaStates.alex,
      (useId==='sofa'||useId==='seat'||useId==='bench'||Boolean(alexWatchSeat)||alexDateSofa||alexReadingSeated||alexDining)&&
        bedStates.alex.progress===0&&!showerStates.alex.active,
      alexReadingStage?frameAnimDt*householdSpeed.read(game):frameAnimDt);
    const alexSeatBase=sofaTransitionPose(sofaStates.alex);
    const gardenSeatPose=benchVisualTargets.alex&&sofaStates.alex.progress>0
      ?outdoorBenchPose(game.world,benchVisualTargets.alex,sofaStates.alex.progress):null;
    if(!gardenSeatPose&&useId!=='bench'&&
      !(alexDining&&alexAction?.targetInstanceId?.startsWith('out-')))
      benchVisualTargets.alex=null;
    const seatPose=gardenSeatPose||(purchasedSeatPrefab(game.world,sofaVisualTargets.alex)
      ?(alexDiningVisual&&alexDiningVisual.chairId===sofaVisualTargets.alex
        ?purchasedDiningSeatPose(game.world,sofaVisualTargets.alex,alexSeatBase,
          sofaStates.alex.progress,alexDiningVisual.side,alexDiningVisual.maxPull)
        :purchasedSeatPose(game.world,sofaVisualTargets.alex,alexSeatBase))
      :furniturePose(game.world,'sofa',
        romanticSofaSlots.alex===null?alexSeatBase:
          {...alexSeatBase,x:alexSeatBase.x+romanticSofaSlotOffset(romanticSofaSlots.alex)},
        sofaVisualTargets.alex))||
      {...display,sofaWeight:0};
    const seating=useId==='sofa'||useId==='seat'||useId==='bench'||Boolean(alexWatchSeat)||alexReadingSeated||alexDining||
      sofaStates.alex.progress>0||alexDateSofa;
    if(!seating){sofaVisualTargets.alex=null;romanticSofaSlots.alex=null;diningVisual.alex=null;}
    if(alexSeatInstanceId!==sofaVisualTargets.alex||
      alexSeatSlot!==romanticSofaSlots.alex){
      alexSeatInstanceId=sofaVisualTargets.alex;
      alexSeatSlot=romanticSofaSlots.alex;
      refreshSofaSeat();
    }
    if(useId==='bed')bedVisualTargets.alex=alexAction?.targetInstanceId??'home-bed-1';
    bedStates.alex=advanceBedTransition(bedStates.alex,
      useId==='bed'&&sofaStates.alex.progress===0&&!showerStates.alex.active,
      alexAction?.bedSlot,frameAnimDt,
      inverseFurniturePose(game.world,'bed',display,bedVisualTargets.alex));
    const bedPose=bedStates.alex.progress>0
      ?furniturePose(game.world,'bed',bedTransitionPose(bedStates.alex),bedVisualTargets.alex):null;
    if(bedStates.alex.progress===0)bedVisualTargets.alex=null;
    const bedding=Boolean(bedPose);
    const pairedTvStand=pairedTv&&!alexWatchSeat
      ?{...pairedTv.places.alex,y:0,pitch:0,
        yaw:furniturePose(game.world,'tv',TV_WATCH_POSE,pairedTv.tvId)?.yaw||0}:null;
    const alexSwimFrame=poolSwimVisualFrame(game.world,alexAction);
    const alexWater=gardenMotionFrame(game.world,alexActor);
    const pose=pairedTvStand||(useId&&!pairedHobby&&!seating&&useId!=='sofa'&&useId!=='bed'&&useId!=='shower'&&useId!=='toilet'&&useId!=='swim'
      ?(useId==='grill'
        ?{x:alexPosition.x,z:alexPosition.z,
          y:(residentAtHome(game,'alex')?lotActorHeight(game.world,alexPosition):0),pitch:0,
          yaw:game.world.outdoors.features.find(f=>
            f.instanceId===alexAction?.targetInstanceId)?.yaw||0}
        :useId==='paint'
        ?easelPaintingPose(game.world,alexAction?.targetInstanceId,alexPosition)
        :furniturePose(game.world,['taking','returning'].includes(alexReadingStage)?'bookcase':useId==='lamp'?'floorlamp':
          useId==='cook'?'stove':useId==='wash'?'sink':useId,
          ACTOR_POSES[useId],alexAction?.id==='dining'||
            (alexAction?.id==='cook'&&useId==='fridge')||
            (alexAction?.id==='grill'&&useId==='fridge')?null:
            (alexAction?.id==='cook'&&useId==='prep')
              ?alexAction.prepInstanceId:alexAction?.targetInstanceId)):null);
    const previousAlexXZ={x:display.x,z:display.z};
    const desired=alexToilet?alexToilet.pose:alexShower?alexShower.pose:bedding?bedPose:seating?seatPose:alexSwimFrame||{
      x:pose?pose.x:legacyPhysicalPosition('alex')?.x??pairTargets?.a.x??alexPosition.x,
      y:pose?pose.y:animationStates.alex.walkBob+(residentAtHome(game,'alex')?lotActorHeight(game.world,alexPosition):0),
      z:pose?pose.z:legacyPhysicalPosition('alex')?.z??pairTargets?.a.z??alexPosition.z,
      pitch:pose?pose.pitch:0,
      yaw:alexWater?alexWater.yaw:pose?pose.yaw:legacyPhysicalPosition('alex')?.yaw??standingSocialYaw(game,'alex')??(socialUsing
        ? Math.atan2(miraPosition.x-alexPosition.x,
          miraPosition.z-alexPosition.z)*180/Math.PI:facing)
    };
    const alexDry=dryWalk.alex.sample(alexPosition,alexRequested,frameAnimDt,!frameActive,
      Boolean(alexToilet||alexShower||bedding||seating||pose||alexSwimFrame||alexWater||
        legacyPhysicalPosition('alex')||pairTargets||standingSocialYaw(game,'alex')!==null));
    if(alexToilet){
      Object.assign(display,alexToilet.pose);facing=alexToilet.pose.yaw;
    }else if(alexShower){
      Object.assign(display,alexShower.pose);facing=alexShower.pose.yaw;
    }else if(bedding){
      Object.assign(display,bedPose);facing=bedPose.yaw;
    }else if(alexSwimFrame){
      const {x,y,z,pitch,yaw}=alexSwimFrame;
      Object.assign(display,{x,y,z,pitch,yaw,roll:0});facing=yaw;
    }else{
      display.x=alexDry?.x??approach(display.x,desired.x,seating||pose?10:11,frameAnimDt);
      display.y=approach(display.y,desired.y,seating||pose?10:10,frameAnimDt);
      display.z=alexDry?.z??approach(display.z,desired.z,seating||pose?10:11,frameAnimDt);
      display.pitch=approach(display.pitch,desired.pitch,3.8,frameAnimDt);
      if(!alexDry)display.yaw=approachAngle(display.yaw,desired.yaw,10,frameAnimDt);
      display.roll=approach(display.roll,0,12,frameAnimDt);
    }
    // Fallback legs use the same rendered displacement as the skinned rig.
    const walking=frameActive&&Boolean(alexDry?.active);
    const alexMotion=advanceVisualGait(gait,previousAlexXZ,display,walking);
    gait=alexMotion.phase;
    if(walking&&alexDry.heading!==null)facing=display.yaw=alexDry.heading;
    if(useId==='wash'&&pose&&washProfileForSku(resolveActionFurniture(game.world,'wash',alexAction.targetInstanceId)?.itemDefinitionId)){
      const settled=settledWashDisplayPose(display,pose);
      if(settled)Object.assign(display,settled);
    }
    // Restore the authoritative target-facing pose on a cold paused hold.
    if(pose&&alexAction?.phase==='using'&&['dresser','wardrobe'].includes(alexAction.id)){
      const spec=meshyFurnitureSpec(resolveActionFurniture(game.world,alexAction.id,alexAction.targetInstanceId)?.itemDefinitionId);
      if(spec?.articulation?.contactCycle){
        if(!frameActive){Object.assign(display,pose,{roll:0});facing=pose.yaw;}
        else {const settled=settledWashDisplayPose(display,pose);if(settled)Object.assign(display,settled);}
      }
    }
    avatar.setPosition(display.x,display.y,display.z);
    avatar.setEulerAngles(display.pitch,display.yaw,display.roll);
    if(frameActive)effectTime+=dt*householdSpeed.read(game);
    animationStates.alex=stepAnimation(animationStates.alex,{
      id:'alex',walking:(walking||Boolean(alexShower?.stepWeight>.015))&&!seating&&!bedding,
      using:alexToilet?'toilet':alexShower?'shower':useId,
      tvTalk:alexAction?.id==='tv'&&alexAction.phase==='using'&&
        alexAction.tvTalk===true,
      watering:alexWater,
      swimJump:alexSwimFrame?.jump,
      swimStage:alexSwimFrame?.stage||alexAction?.stage,
      swimStroke:alexSwimFrame?.stroke||0,
      musicActivityId:pairedMusic?MUSIC_ACTIVITY_ID:
        alexAction?.id==='music'?alexAction.activityId:null,
      musicStyleId:pairedMusic?'music.calm':
        alexAction?.id==='music'?alexAction.contentId:null,
      musicElapsed:pairedMusic?game.socialAction.elapsed:
        alexAction?.id==='music'?alexAction.elapsed:null,
      showerStep:alexShower?.stepWeight||0,showerWater:Boolean(alexShower?.water),
      showerExiting:Boolean(alexShower&&useId!=='shower'),
      toiletSitWeight:alexToilet?.seated||0,
      toiletStep:alexToilet?.walkWeight||0,
      sofaWeight:seatPose.sofaWeight,
      romanticSeatTurn:alexDateSofa
        ?(romanticSofaSlots.alex===0?-12:12)*eveningFrame.weight:0,
      tvGazeYaw:alexWatchSeat?tvSofaView(game.world,alexWatchSeat,
        pairedTv?.tvId||alexAction?.targetInstanceId)?.torsoYaw||0:0,
      bedStepWeight:bedPose?.bedStepWeight||0,
      bedSitWeight:bedPose?.bedSitWeight||0,
      bedReclineWeight:bedPose?.bedReclineWeight||0,
      bedSwingWeight:bedPose?.bedSwingWeight||0,
      bedSide:bedPose?.bedSide||null,bedJoints:bedPose?.bedJoints,bedFootYaw:bedPose?.bedFootYaw,
      social:socialUsing&&!pairedTv&&!pairedHobby&&!hugFrame.active&&!kissFrame.active?game.socialAction.kind:null,
      eveningWeight:eveningFrame.gestureWeight,
      hugWeight:hugFrame.weight,
      kissWeight:kissFrame.weight,
      fridgeReach:alexFridge?.reach||0,fridgeEat:alexFridge?.eat||0,
      fridgeChew:alexFridge?.chew||0,
      gait:alexShower?alexShower.gaitMeters*WALK_PHASE_PER_METER:gait,
      mood:alexActor?.mind?.mood?.value,energy:alexActor?.needs?.energy
    },frameAnimDt);
    // Contact gait is phase-accurate only when the root dip is applied in
    // the SAME frame as its ankle joints; the old display spring lagged one.
    // Never override the directly controlled bed/sofa/shower interaction root.
    if(!alexShower&&!alexToilet&&!bedding&&!seating&&!pose&&!socialUsing&&!alexSwimFrame){
      display.y=approach(display.y,animationStates.alex.walkBob+
        (residentAtHome(game,'alex')?lotActorHeight(game.world,alexPosition):0),10,frameAnimDt);
      avatar.setPosition(display.x,display.y,display.z);
    }
    applyCharacterAnimation(alexRig,animationStates.alex);
    applyShowerAppearance(alexRig,Boolean(alexShower?.privacy||alexToilet?.privacy),Boolean(alexShower?.bathing));
    const alexCarryMeal=alexAction?.id==='dining'&&
      ['toSeat','eating'].includes(alexAction.diningStage);
    snack.enabled=Boolean((alexFridge&&alexFridge.handFood>.012)||alexCarryMeal);
    if(snack.enabled){
      const size=alexCarryMeal?(alexDining?Math.max(.20,1-alexAction.elapsed/ACTIONS.dining.duration):.85):alexFridge.handFood;
      snack.setLocalScale(.20*size,.17*size,.20*size);
    }
    book.enabled=pairedBooks||(using&&useId==='sofa')||
      (alexAction?.id==='hobby'&&
       (readingHasBook(alexAction)||alexReadingStage==='taking'));
    // Mira uses the same pose definitions, but maintains her own position and gait.
    const miraUsing=miraAction?.phase==='using';
    const miraUseId=miraUsing?(miraAction.id==='dining'&&
      miraAction.diningStage==='taking'?'fridge':
      miraAction.id==='cook'&&['taking','storing'].includes(miraAction.cookStage)?'fridge':
      miraAction.id==='cook'&&miraAction.cookStage==='preparing'?'prep':
      miraAction.id==='grill'&&miraAction.grillStage==='storing'?'fridge':
      miraAction.id):
      miraPairedTv?'tv':pairedBooks?'hobby':pairedMusic?'music':null;
    const miraDining=miraUseId==='dining'&&miraAction?.diningStage==='eating';
    const miraDiningVisual=miraDining?diningVisualFor('mira',miraAction):diningVisual.mira;
    const miraFridge=miraUseId==='fridge'?fridgeActionFrame(miraAction,ACTIONS.fridge.duration):null;
    showerStates.mira=advanceShowerTransition(showerStates.mira,miraUseId==='shower',
      miraAction?.elapsed||0,actionDuration(miraAction)||ACTIONS.shower.duration,frameAnimDt,
      inverseFurniturePose(game.world,'shower',miraDisplay).yaw);
    const miraShower=showerStates.mira.frame?{...showerStates.mira.frame,
      pose:furniturePose(game.world,'shower',showerStates.mira.frame.pose)}:null;
    toiletStates.mira=advanceToiletTransition(toiletStates.mira,miraUseId==='toilet',
      miraAction?.elapsed||0,actionDuration(miraAction)||ACTIONS.toilet.duration,frameAnimDt,
      inverseFurniturePose(game.world,'toilet',miraDisplay).yaw);
    const miraToilet=toiletStates.mira.frame?{...toiletStates.mira.frame,
      pose:furniturePose(game.world,'toilet',toiletStates.mira.frame.pose)}:null;
    const miraReadingStage=readingStage(miraAction);
    const miraReadingSeated=readingIsSeated(miraAction);
    const miraRequested=legacyWalkRequested('mira',miraAction);
    const miraWatchSeat=miraUseId==='tv'
      ?(miraPairedTv?.places?.mira?.seatId||miraAction?.watchSeatInstanceId):null;
    const miraDateSofa=romanticSofa.active;
    if(miraDateSofa){
      sofaVisualTargets.mira=romanticSofa.sofaId;
      romanticSofaSlots.mira=sofaDateFor('mira');
    }else if(miraUseId==='sofa'||miraUseId==='seat'||miraWatchSeat||miraReadingSeated||miraDining)
      sofaVisualTargets.mira=miraDining?miraAction.diningSeatInstanceId:
        miraReadingSeated?miraAction.readingSeatInstanceId:
        (miraWatchSeat||miraAction?.targetInstanceId)||null;
    if(miraUseId==='bench'&&miraAction?.phase==='using')
      benchVisualTargets.mira=miraAction.targetInstanceId;
    if(miraDining&&miraAction?.targetInstanceId?.startsWith('out-'))
      benchVisualTargets.mira=miraAction.diningSeatInstanceId;
    sofaStates.mira=advanceSofaTransition(sofaStates.mira,
      (miraUseId==='sofa'||miraUseId==='seat'||miraUseId==='bench'||Boolean(miraWatchSeat)||miraDateSofa||miraReadingSeated||miraDining)&&
        bedStates.mira.progress===0&&!showerStates.mira.active,
      miraReadingStage?frameAnimDt*householdSpeed.read(game):frameAnimDt);
    const miraSeatBase=sofaTransitionPose(sofaStates.mira);
    const gardenMiraPose=benchVisualTargets.mira&&sofaStates.mira.progress>0
      ?outdoorBenchPose(game.world,benchVisualTargets.mira,sofaStates.mira.progress):null;
    if(!gardenMiraPose&&miraUseId!=='bench'&&
      !(miraDining&&miraAction?.targetInstanceId?.startsWith('out-')))
      benchVisualTargets.mira=null;
    const miraSeatPose=gardenMiraPose||(purchasedSeatPrefab(game.world,sofaVisualTargets.mira)
      ?(miraDiningVisual&&miraDiningVisual.chairId===sofaVisualTargets.mira
        ?purchasedDiningSeatPose(game.world,sofaVisualTargets.mira,miraSeatBase,
          sofaStates.mira.progress,miraDiningVisual.side,miraDiningVisual.maxPull)
        :purchasedSeatPose(game.world,sofaVisualTargets.mira,miraSeatBase))
      :furniturePose(game.world,'sofa',
        romanticSofaSlots.mira===null?miraSeatBase:
          {...miraSeatBase,x:miraSeatBase.x+romanticSofaSlotOffset(romanticSofaSlots.mira)},
        sofaVisualTargets.mira))||
      {...miraDisplay,sofaWeight:0};
    const miraSeating=miraUseId==='sofa'||miraUseId==='seat'||miraUseId==='bench'||Boolean(miraWatchSeat)||miraReadingSeated||miraDining||
      sofaStates.mira.progress>0||miraDateSofa;
    if(!miraSeating){sofaVisualTargets.mira=null;romanticSofaSlots.mira=null;diningVisual.mira=null;}
    const miraMeshSeatId=miraSeating&&!gardenMiraPose&&seatFootPlantEnabled&&seatContactEnabled
      ?sofaVisualTargets.mira??'home-sofa-1':null;
    if(miraSeatInstanceId!==miraMeshSeatId||miraSeatSlot!==romanticSofaSlots.mira){
      miraSeatInstanceId=miraMeshSeatId;
      miraSeatSlot=romanticSofaSlots.mira;
      miraSupport=miraMeshSeatId?makeSofaSeat(miraMeshSeatId,miraSeatSlot):null;
    }
    // Both residents' chair roots share the same reversible animation curve.
    renderDiningChairOffsets();
    if(miraUseId==='bed')bedVisualTargets.mira=miraAction?.targetInstanceId??'home-bed-1';
    bedStates.mira=advanceBedTransition(bedStates.mira,
      miraUseId==='bed'&&sofaStates.mira.progress===0&&!showerStates.mira.active,
      miraAction?.bedSlot,frameAnimDt,
      inverseFurniturePose(game.world,'bed',miraDisplay,bedVisualTargets.mira));
    const miraBedPose=bedStates.mira.progress>0
      ?furniturePose(game.world,'bed',bedTransitionPose(bedStates.mira),bedVisualTargets.mira):null;
    if(bedStates.mira.progress===0)bedVisualTargets.mira=null;
    const miraBedding=Boolean(miraBedPose);
    const pairedTvMiraStand=miraPairedTv&&!miraWatchSeat
      ?{...miraPairedTv.places.mira,y:0,pitch:0,
        yaw:furniturePose(game.world,'tv',TV_WATCH_POSE,miraPairedTv.tvId)?.yaw||0}:null;
    const miraPose=pairedTvMiraStand||(miraUseId&&!pairedHobby&&!miraSeating&&miraUseId!=='sofa'&&miraUseId!=='bed'&&miraUseId!=='shower'&&miraUseId!=='toilet'&&miraUseId!=='swim'
      ?(miraUseId==='grill'
        ?{x:miraPosition.x,z:miraPosition.z,
          y:(residentAtHome(game,'mira')?lotActorHeight(game.world,miraPosition):0),pitch:0,
          yaw:game.world.outdoors.features.find(f=>
            f.instanceId===miraAction?.targetInstanceId)?.yaw||0}
        :miraUseId==='paint'
        ?easelPaintingPose(game.world,miraAction?.targetInstanceId,miraPosition)
        :furniturePose(game.world,['taking','returning'].includes(miraReadingStage)?'bookcase':miraUseId==='lamp'?'floorlamp':
          miraUseId==='cook'?'stove':miraUseId==='wash'?'sink':miraUseId,
          ACTOR_POSES[miraUseId],miraAction?.id==='dining'||
            (miraAction?.id==='cook'&&miraUseId==='fridge')||
            (miraAction?.id==='grill'&&miraUseId==='fridge')?null:
            (miraAction?.id==='cook'&&miraUseId==='prep')
              ?miraAction.prepInstanceId:miraAction?.targetInstanceId)):null);
    const previousMiraXZ={x:miraDisplay.x,z:miraDisplay.z};
    const miraSwimFrame=poolSwimVisualFrame(game.world,miraAction);
    const miraWater=gardenMotionFrame(game.world,miraActor);
    const miraDesired=miraToilet?miraToilet.pose:miraShower?miraShower.pose:miraBedding?miraBedPose:miraSeating?miraSeatPose:miraSwimFrame||{
      x:miraPose?miraPose.x:legacyPhysicalPosition('mira')?.x??pairTargets?.b.x??miraPosition.x,
      y:miraPose?miraPose.y:animationStates.mira.walkBob+(residentAtHome(game,'mira')?lotActorHeight(game.world,miraPosition):0),
      z:miraPose?miraPose.z:legacyPhysicalPosition('mira')?.z??pairTargets?.b.z??miraPosition.z,
      pitch:miraPose?miraPose.pitch:0,
      yaw:miraWater?miraWater.yaw:miraPose?miraPose.yaw:legacyPhysicalPosition('mira')?.yaw??standingSocialYaw(game,'mira')??(socialUsing
        ? Math.atan2(alexPosition.x-miraPosition.x,
          alexPosition.z-miraPosition.z)*180/Math.PI:miraFacing)
    };
    const miraDry=dryWalk.mira.sample(miraPosition,miraRequested,frameAnimDt,!frameActive,
      Boolean(miraToilet||miraShower||miraBedding||miraSeating||miraPose||miraSwimFrame||miraWater||
        legacyPhysicalPosition('mira')||pairTargets||standingSocialYaw(game,'mira')!==null));
    if(miraToilet){
      Object.assign(miraDisplay,miraToilet.pose);miraFacing=miraToilet.pose.yaw;
    }else if(miraShower){
      Object.assign(miraDisplay,miraShower.pose);miraFacing=miraShower.pose.yaw;
    }else if(miraBedding){
      Object.assign(miraDisplay,miraBedPose);miraFacing=miraBedPose.yaw;
    }else if(miraSwimFrame){
      const {x,y,z,pitch,yaw}=miraSwimFrame;
      Object.assign(miraDisplay,{x,y,z,pitch,yaw,roll:0});miraFacing=yaw;
    }else{
      miraDisplay.x=miraDry?.x??approach(miraDisplay.x,miraDesired.x,miraSeating||miraPose?10:11,frameAnimDt);
      miraDisplay.y=approach(miraDisplay.y,miraDesired.y,miraSeating||miraPose?10:10,frameAnimDt);
      miraDisplay.z=miraDry?.z??approach(miraDisplay.z,miraDesired.z,miraSeating||miraPose?10:11,frameAnimDt);
      miraDisplay.pitch=approach(miraDisplay.pitch,miraDesired.pitch,3.8,frameAnimDt);
      if(!miraDry)miraDisplay.yaw=approachAngle(miraDisplay.yaw,miraDesired.yaw,10,frameAnimDt);
      miraDisplay.roll=approach(miraDisplay.roll,0,12,frameAnimDt);
    }
    const miraWalking=frameActive&&Boolean(miraDry?.active);
    const miraMotion=advanceVisualGait(miraGait,previousMiraXZ,miraDisplay,miraWalking);
    miraGait=miraMotion.phase;
    if(miraWalking&&miraDry.heading!==null)miraFacing=miraDisplay.yaw=miraDry.heading;
    if(miraUseId==='wash'&&miraPose&&washProfileForSku(resolveActionFurniture(game.world,'wash',miraAction.targetInstanceId)?.itemDefinitionId)){
      const settled=settledWashDisplayPose(miraDisplay,miraPose);
      if(settled)Object.assign(miraDisplay,settled);
    }
    // Restore the authoritative target-facing pose on a cold paused hold.
    if(miraPose&&miraAction?.phase==='using'&&['dresser','wardrobe'].includes(miraAction.id)){
      const spec=meshyFurnitureSpec(resolveActionFurniture(game.world,miraAction.id,miraAction.targetInstanceId)?.itemDefinitionId);
      if(spec?.articulation?.contactCycle){
        if(!frameActive){Object.assign(miraDisplay,miraPose,{roll:0});miraFacing=miraPose.yaw;}
        else {const settled=settledWashDisplayPose(miraDisplay,miraPose);if(settled)Object.assign(miraDisplay,settled);}
      }
    }
    miraAvatar.setPosition(miraDisplay.x,miraDisplay.y,miraDisplay.z);
    miraAvatar.setEulerAngles(miraDisplay.pitch,miraDisplay.yaw,miraDisplay.roll);
    animationStates.mira=stepAnimation(animationStates.mira,{
      id:'mira',walking:(miraWalking||Boolean(miraShower?.stepWeight>.015))&&!miraSeating&&!miraBedding,
      using:miraToilet?'toilet':miraShower?'shower':miraUseId,
      tvTalk:miraAction?.id==='tv'&&miraAction.phase==='using'&&
        miraAction.tvTalk===true,
      watering:miraWater,
      swimJump:miraSwimFrame?.jump,
      swimStage:miraSwimFrame?.stage||miraAction?.stage,
      swimStroke:miraSwimFrame?.stroke||0,
      musicActivityId:pairedMusic?MUSIC_ACTIVITY_ID:
        miraAction?.id==='music'?miraAction.activityId:null,
      musicStyleId:pairedMusic?'music.calm':
        miraAction?.id==='music'?miraAction.contentId:null,
      musicElapsed:pairedMusic?game.socialAction.elapsed:
        miraAction?.id==='music'?miraAction.elapsed:null,
      showerStep:miraShower?.stepWeight||0,showerWater:Boolean(miraShower?.water),
      showerExiting:Boolean(miraShower&&miraUseId!=='shower'),
      toiletSitWeight:miraToilet?.seated||0,
      toiletStep:miraToilet?.walkWeight||0,
      sofaWeight:miraSeatPose.sofaWeight,
      romanticSeatTurn:miraDateSofa
        ?(romanticSofaSlots.mira===0?-12:12)*eveningFrame.weight:0,
      tvGazeYaw:miraWatchSeat?tvSofaView(game.world,miraWatchSeat,
        miraPairedTv?.tvId||miraAction?.targetInstanceId)?.torsoYaw||0:0,
      bedStepWeight:miraBedPose?.bedStepWeight||0,
      bedSitWeight:miraBedPose?.bedSitWeight||0,
      bedReclineWeight:miraBedPose?.bedReclineWeight||0,
      bedSwingWeight:miraBedPose?.bedSwingWeight||0,
      bedSide:miraBedPose?.bedSide||null,bedJoints:miraBedPose?.bedJoints,bedFootYaw:miraBedPose?.bedFootYaw,
      social:socialUsing&&!miraPairedTv&&!pairedHobby&&!hugFrame.active&&!kissFrame.active?game.socialAction.kind:null,
      eveningWeight:eveningFrame.gestureWeight,
      hugWeight:hugFrame.weight,
      kissWeight:kissFrame.weight,
      fridgeReach:miraFridge?.reach||0,fridgeEat:miraFridge?.eat||0,
      fridgeChew:miraFridge?.chew||0,
      gait:miraShower?miraShower.gaitMeters*WALK_PHASE_PER_METER:miraGait,
      mood:miraActor?.mind?.mood?.value,energy:miraActor?.needs?.energy
    },frameAnimDt);
    if(!miraShower&&!miraToilet&&!miraBedding&&!miraSeating&&!miraPose&&!socialUsing&&!miraSwimFrame){
      miraDisplay.y=approach(miraDisplay.y,animationStates.mira.walkBob+
        (residentAtHome(game,'mira')?lotActorHeight(game.world,miraPosition):0),10,frameAnimDt);
      miraAvatar.setPosition(miraDisplay.x,miraDisplay.y,miraDisplay.z);
    }
    applyCharacterAnimation(miraRig,animationStates.mira);
    applyShowerAppearance(miraRig,Boolean(miraShower?.privacy||miraToilet?.privacy),Boolean(miraShower?.bathing));
    const miraCarryMeal=miraAction?.id==='dining'&&
      ['toSeat','eating'].includes(miraAction.diningStage);
    miraSnack.enabled=Boolean((miraFridge&&miraFridge.handFood>.012)||miraCarryMeal);
    if(miraSnack.enabled){
      const size=miraCarryMeal?(miraDining?Math.max(.20,1-miraAction.elapsed/ACTIONS.dining.duration):.85):miraFridge.handFood;
      miraSnack.setLocalScale(.20*size,.17*size,.20*size);
    }
    miraBook.enabled=pairedBooks||(miraUsing&&miraUseId==='sofa')||
      (miraAction?.id==='hobby'&&
        (readingHasBook(miraAction)||miraReadingStage==='taking'));
    // Mira retains one 3D skin for sofa, bed, fridge and clothed shower
    // entry/exit. The original game owns shower water, cover, full avatar
    // privacy and all simulation/save state; no private body is visible.
    const miraMeshShown=meshyMira.update({
      preferred:meshyPreferred&&miraPresent,
      paused:!frameActive,dt:frameAnimDt,
      walking:Boolean(miraDry?.active),dryWalk:miraDry,
      social:socialUsing&&!miraPairedTv&&!pairedHobby?game.socialAction.kind:null,
      hugFrame:hugFor('mira'),kissFrame:physicalFor('mira')?.kind==='kiss'?physicalFor('mira').frame:kissMiraFrame,
      actionId:(miraUseId==='seat'||miraUseId==='bench'||miraDining)?'sofa':miraUseId,
      outdoorFrame:miraWater||miraSwimFrame,
      readingStage:pairedBooks?'reading':miraReadingStage,
      readingStepElapsed:miraAction?.readingStepElapsed??0,
      readingElapsed:pairedBooks?game.socialAction.elapsed:miraAction?.id==='hobby'?miraAction.elapsed:null,
      musicFrame:miraAction?.id==='music'?{
        phase:miraAction.phase,
        activityId:miraAction.activityId,
        contentId:miraAction.contentId,
        elapsed:miraAction.elapsed
      }:pairedMusic?{phase:'using',activityId:MUSIC_ACTIVITY_ID,
        contentId:'music.calm',elapsed:game.socialAction.elapsed}:null,
      diningFrame:miraDining?{phase:'using',activityId:'dining.meal',elapsed:miraAction.elapsed}:null,
      storageContact:!!storageGraspProfile('mira',miraAction),
      kitchenFrame:bindDish('mira',kitchenMotionFrame(game.world,miraActor)),
      paintingFrame:miraUseId==='paint'?{phase:'using',elapsed:miraAction?.elapsed||0}:null,
      sofaBusy:sofaStates.mira.progress>0,
      sofaWeight:miraSeatPose.sofaWeight,
      seat:gardenMiraPose&&seatContactEnabled?outdoorBenchSurface(game.world,benchVisualTargets.mira):
        miraMeshSeatId&&meshyFurniture.hasModel(decorNodes.get(miraMeshSeatId))?miraSupport:null,
      bedBusy:bedStates.mira.progress>0,
      bedFrame:miraBedPose,
      platformBed:miraBedding&&meshyFurniture.hasModel(decorNodes.get(bedVisualTargets.mira)),
      bedProgress:bedStates.mira.progress,
      showerBusy:showerStates.mira.active,
      showerFrame:miraShower,
      toiletBusy:toiletStates.mira.active,
      toiletFrame:miraToilet,
      fridgeBusy:fridgeLeaving.mira,
      fridgeFrame:miraFridge||carriedFridgePortion(miraAction)
    });
    // The procedural book belongs to a hidden elbow; never show it floating.
    if(miraMeshShown&&(miraUseId==='sofa'||miraAction?.id==='hobby'))
      miraBook.enabled=false;
    if(miraMeshShown&&pairedBooks)miraBook.enabled=false;
    // The old snack is on the hidden procedural elbow, not the Meshy hand.
    if(miraMeshShown&&(miraUseId==='fridge'||miraCarryMeal))miraSnack.enabled=false;
    miraRig.paintbrush.enabled=Boolean(miraUseId==='paint'&&!miraMeshShown);
    // Alex stays on the same 3D rig for bed and fridge when their verified
    // skeleton controllers exist. The original simulation/root still owns
    // mattress placement, both bed slots, shower movement and opaque privacy.
    const meshyShown=meshyAlex.update({
      preferred:meshyPreferred&&alexPresent,
      paused:!frameActive,dt:frameAnimDt,
      // Preserve the Walking clip on pause: playback freezes but the
      // resident has not arrived at the destination.
      walking:Boolean(alexDry?.active),dryWalk:alexDry,
      worldMinutes:game.minutes,
      mood:alexActor?.mind?.mood?.value,
      energy:alexActor?.needs?.energy,
      social:socialUsing&&!pairedTv&&!pairedHobby?game.socialAction.kind:null,
      socialInitiator:socialUsing&&game.socialAction.initiator==='alex',
      socialElapsed:socialUsing?game.socialAction.elapsed:null,
      hugFrame:hugFor('alex'),kissFrame:physicalFor('alex')?.kind==='kiss'?physicalFor('alex').frame:kissAlexFrame,
      actionId:(useId==='seat'||useId==='bench'||alexDining)?'sofa':useId,
      outdoorFrame:alexWater||alexSwimFrame,
      readingStage:pairedBooks?'reading':alexReadingStage,
      readingStepElapsed:alexAction?.readingStepElapsed??0,
      readingElapsed:pairedBooks?game.socialAction.elapsed:alexAction?.id==='hobby'?alexAction.elapsed:null,
      musicFrame:alexAction?.id==='music'?{
        phase:alexAction.phase,activityId:alexAction.activityId,
        contentId:alexAction.contentId,elapsed:alexAction.elapsed
      }:pairedMusic?{phase:'using',activityId:MUSIC_ACTIVITY_ID,
        contentId:'music.calm',elapsed:game.socialAction.elapsed}:null,
      diningFrame:alexDining?{phase:'using',activityId:'dining.meal',elapsed:alexAction.elapsed}:null,
      storageContact:!!storageGraspProfile('alex',alexAction),
      kitchenFrame:bindDish('alex',kitchenMotionFrame(game.world,alexActor)),
      paintingFrame:useId==='paint'?{phase:'using',elapsed:alexAction?.elapsed||0}:null,
      sofaBusy:sofaStates.alex.progress>0,
      sofaWeight:seatPose.sofaWeight,
      seat:seatContactEnabled?(gardenSeatPose?outdoorBenchSurface(game.world,benchVisualTargets.alex):alexDiningVisual&&
        alexDiningVisual.chairId===sofaVisualTargets.alex
        ?purchasedDiningSeatSurface(game.world,alexDiningVisual.chairId,
          diningChairPullOffset(sofaStates.alex.progress,alexDiningVisual.maxPull))
        :livingSofaSeat):null,
      seatMode,
      bedBusy:bedStates.alex.progress>0,
      bedFrame:bedPose,
      platformBed:bedding&&meshyFurniture.hasModel(decorNodes.get(bedVisualTargets.alex)),
      showerBusy:showerStates.alex.active,
      showerFrame:alexShower,
      toiletBusy:toiletStates.alex.active,
      toiletFrame:alexToilet,
      fridgeBusy:fridgeLeaving.alex,
      fridgeFrame:alexFridge||carriedFridgePortion(alexAction)
    });
    // The old snack is attached to the hidden procedural elbow; use the
    // new Meshy hand-bone prop instead, never show both at once.
    if(meshyShown&&(useId==='fridge'||alexCarryMeal))snack.enabled=false;
    alexRig.paintbrush.enabled=Boolean(useId==='paint'&&!meshyShown);
    // The existing procedural book is attached to the old right elbow.
    // Never let it float beside the Meshy hand until a real socket exists.
    if(meshyShown&&(useId==='sofa'||alexAction?.id==='hobby'))
      book.enabled=false;
    if(meshyShown&&pairedBooks)book.enabled=false;
    // The final rendered arm chains own one cooked dish, including cold
    // pause and the transfer onto the actual refrigerator shelf.
    for(const id of [...HOUSEHOLD_IDS,...casFigures.keys()]){
      const native=HOUSEHOLD_IDS.includes(id);
      const actor=native?sceneActor(id):getActor(game,id),action=actor?.action;
      const transfer=cookedTransfer(action);
      const valid=transfer&&!furnishMode&&!buildMode&&!outdoorMode&&residentAtHome(game,id)&&
        (action.id==='cook'?resolveActionFurniture(game.world,'cook',action.targetInstanceId):
          outdoorGrill(game.world,action.targetInstanceId))&&resolveActionFurniture(game.world,'fridge');
      if(!native&&!transfer){
        carryArms.delete(id);
        continue;
      }
      const drawn=native?cookedCarry[id]:casPropsFor(id);
      const rig=valid&&storageRigFor(id);
      let entry=carryArms.get(id);
      if(entry?.model!==rig?.model){
        const solver=rig&&mealArms(pc,rig);
        entry=solver?{model:rig.model,solver}:null;
        if(entry)carryArms.set(id,entry);else carryArms.delete(id);
      }
      if(!native&&transfer)drawn.tray.setLocalScale(.37,.025,.32);
      drawn.tray.enabled=drawn.food.enabled=Boolean(rig&&entry?.solver.carry(drawn,transfer,liveFridgeLayout()?.shelfTarget));
    }
    // Plates and their portions track the chosen purchased table and real seat.
    // Cancellation, completion, storage or removal hides them immediately.
    for(const id of Object.keys(diningDishes))if(!residentIdsForSimulation(game).includes(id)){
      diningDishes[id].plate.destroy();diningDishes[id].food.destroy();delete diningDishes[id];
    }
    for(const id of residentIdsForSimulation(game)){
      const a=getActor(game,id)?.action;
      const pos=a?.id==='dining'&&a.phase==='using'&&a.diningStage==='eating'
        ?diningPlatePosition(game.world,a.targetInstanceId,a.diningSeatInstanceId):null;
      if(!pos&&!diningDishes[id])continue;
      const dish=diningDish(id);
      dish.plate.enabled=Boolean(pos);dish.food.enabled=Boolean(pos);
      if(pos){
        const held=presentedDishes.get(id);
        const p=held?.target===a.targetInstanceId&&held.seat===a.diningSeatInstanceId?
          held.position:{...pos,y:plateHeight(a.targetInstanceId,pos.y)};
        dish.plate.setPosition(p.x,p.y,p.z);
        dish.food.setPosition(p.x,p.y+.055,p.z);
        const size=Math.max(.07,1-a.elapsed/ACTIONS.dining.duration);
        dish.food.setLocalScale(.23*size,.075,.18*size);
      }
    }
    for(const grill of grillAnimated){
      const actor=residentIdsForSimulation(game).map(id=>getActor(game,id)).find(a=>
        a?.action?.id==='grill'&&a.action.phase==='using'&&
        a.action.grillStage==='cooking'&&
        a.action.targetInstanceId===grill.instanceId);
      for(const food of grill.foodPieces)food.enabled=Boolean(actor);
      for(let i=0;i<grill.skewers.length;i++)
        grill.skewers[i].setLocalEulerAngles(
          actor?Math.sin(actor.action.elapsed*2*Math.PI/3.8+i*2)*22:0,0,0);
    }
    // Imported GLB roots are outside the legacy avatar hierarchy, hence
    // BOTH the skin preference and the procedural rig must hide off-lot sims.
    avatar.enabled=alexPresent;
    miraAvatar.enabled=miraPresent;
    alexSelected.enabled=alexPresent&&game.selectedSim==='alex' && !using &&
      !residentAwayAtWork(game,'alex');
    miraSelected.enabled=miraPresent&&game.selectedSim==='mira' && !miraUsing &&
      !residentAwayAtWork(game,'mira');
    // F4G appliance animation is visual-only; only the domain mints meals and XP.
    for(const item of game.world.furniture.instances){
      if(!['stove','prep','sink'].includes(item.prefabId))continue;
      const node=decorNodes.get(item.instanceId);
      if(!node)continue;
      const actor=residentIdsForSimulation(game).map(id=>getActor(game,id)).find(resident=>
        resident?.action?.id==='cook'&&resident.action.phase==='using'&&
        (item.prefabId==='stove'&&resident.action.cookStage==='cooking'&&
          resident.action.targetInstanceId===item.instanceId||
         item.prefabId==='prep'&&resident.action.cookStage==='preparing'&&
          resident.action.prepInstanceId===item.instanceId));
      const active=Boolean(actor)&&item.location==='home'&&!furnishMode;
      // Washing and cooking may update props, never the base representation.
      if(item.prefabId==='stove'){
        const copperA2=hasFittedCookware(item.itemDefinitionId)&&meshyFurniture.hasModel(node);
        const pot=node.findByName('F4G cooking pot');
        if(pot){
          if(active){
            pot.setLocalPosition(copperA2 ? .256038538104774 : 0,1.075,copperA2 ? -.10038538609 : -.09);
            pot.setLocalScale(copperA2 ? .44 : .51,.18,copperA2 ? .36 : .47);
          }
          syncCopperPot(node,pot,active,copperA2);
        }
        const spoon=node.findByName('F4G stirring spoon');
        if(spoon){
          // A2 uses the existing hand-held tool, not a second floating spoon.
          // Preserve the procedural fallback and all other SKU behavior.
          spoon.enabled=active&&!copperA2;
          if(active){
            spoon.setLocalPosition(.12+Math.sin(effectTime*4)*.075,
              1.26+Math.sin(effectTime*6)*.03,-.05);
            spoon.setLocalEulerAngles(0,0,Math.sin(effectTime*5)*24);
          }
        }
        for(let i=0;i<3;i++){
          const steam=node.findByName('F4G cooking steam '+i);
          if(!steam)continue;
          steam.enabled=active;
          if(active)steam.setLocalPosition((copperA2 ? .256038538104774 : 0)+(i-1)*.12+
            Math.sin(effectTime*2.0+i)*.035,
            1.32+i*.13+Math.sin(effectTime*1.8+i)*.065,copperA2 ? -.10038538609 : -.10);
        }
      }else if(item.prefabId==='prep'){
        // Never leave a cooked dish on the worktop: props exist only during
        // the real preparation stage, then disappear on walk/finish/cancel.
        const chopped=node.findByName('F4G chopped ingredients');
        const directPrep=hasFittedPrep(item.itemDefinitionId)&&residentIdsForSimulation(game).some(id=>{
          const a=getActor(game,id)?.action;
          return a?.id==='prep'&&a.phase==='using'&&a.targetInstanceId===item.instanceId;
        })&&item.location==='home'&&!furnishMode;
        const board=syncPrepBoard(node,active||directPrep);
        if(chopped){
          const handled=syncPrepIngredients(node,chopped,active||directPrep,board,actor?.action?.recipeId,!active&&directPrep);
          if(!handled)chopped.enabled=active||directPrep;
          if(hasFittedPrep(item.itemDefinitionId)){
            chopped.setLocalPosition(...(board?PREP_BOARD.ingredientPosition:[-.17,.9925,-.27]));
            chopped.setLocalScale(...(board?PREP_BOARD.ingredientScale:[.36,.095,.25]));
          }
        }
        const bowl=node.findByName('F4G prep bowl');
        syncPrepBowl(node,bowl,active);
      }
    }
    // Every visible plate is mapped to the canonical count and real home
    // stations on each render, including pause, reload and editor movement.
    const dishPlan=dirtyDishVisualPlan(game.kitchen,game.world);
    for(let i=0;i<DISH_VISUAL_CAP;i++){
      const node=dirtyDishNodes[i],point=dishPlan.visible[i];
      node.enabled=Boolean(point)&&!furnishMode;
      if(point)node.setPosition(point.x,point.y,point.z);
    }
    const dishAlert=$('dish-alert');
    dishAlert.hidden=dishPlan.count===0||furnishMode;
    if(dishPlan.count>0){
      const label=String(dishPlan.count);
      if($('dish-alert-count').textContent!==label)
        $('dish-alert-count').textContent=label;
      const a11y='Грязных тарелок: '+label+'. Нажмите, чтобы открыть мойку';
      if(dishAlert.getAttribute('aria-label')!==a11y)
        dishAlert.setAttribute('aria-label',a11y);
    }
    // R5b never writes to the simulator. Tableware only follows existing
    // home furniture and vanishes instantly on refusal, exit or furnishing.
    for(const item of game.world.furniture.instances){
      if(item.prefabId!=='table')continue;
      const decor=decorNodes.get(item.instanceId)?.findByName('R5b romantic tableware');
      if(decor)decor.enabled=item.location==='home'&&
        eveningFrame.tableInstanceId===item.instanceId;
    }
    dateLight.enabled=eveningFrame.active&&eveningFrame.weight>.001;
    if(dateLight.enabled&&eveningFrame.center){
      dateLight.setPosition(eveningFrame.center.x,1.42,eveningFrame.center.z);
      dateLight.light.intensity=.28*eveningFrame.weight;
    }
    for(let i=0;i<dateAccents.length;i++){
      const point=eveningFrame.accents[i],accent=dateAccents[i];
      accent.enabled=Boolean(point);
      if(point){accent.setPosition(point.x,point.y,point.z);
        accent.setLocalScale(point.size,point.size,point.size);}
    }
    // H5a artwork entities are independent of their source stations.
    updateArtworkNodes();
    // F4E: interaction visuals depend only on the real targeted action.
    // Lights persist in v1, while drawers, doors and mirror highlights close
    // automatically after completion, interruption or save reload.
    const c3Residents=residentSceneOccupants(game).map(pos=>({...pos,away:residentUnavailableForHome(game,pos.id)}));
    const lightingStates=new Map();
    for(const item of game.world.furniture.instances){
      if(item.location!=='home')continue;
      const node=decorNodes.get(item.instanceId);
      if(!node?.enabled)continue;
      if(item.prefabId==='floorlamp')
        lightingStates.set(item.instanceId,lampIsOn(game.world,item.instanceId));
      if(MOUNTED_LIGHTS[item.itemDefinitionId]){
        const previous=node.findByName('C3 mounted lamp light')?.light?.enabled||false;
        lightingStates.set(item.instanceId,mountedLightIsOn({fixture:item,
          construction:game.world.construction,calendar:game.calendar,
          minutes:game.minutes,residents:c3Residents,previous}));
      }
    }
    const litIds=new Set(prioritizeVisibleLights(
      game.world.furniture.instances.map(item=>({...item,
        on:lightingStates.get(item.instanceId)===true})),c3Residents,5));
    for(const item of game.world.furniture.instances){
      if(item.location!=='home')continue;
      const node=decorNodes.get(item.instanceId);
      if(!node?.enabled)continue;
      if(item.prefabId==='floorlamp'){
        const light=node.findByName('F4E lamp light');
        if(light?.light){
          light.light.enabled=litIds.has(item.instanceId);
          const bulb=light.findByName('F4E lamp bulb');
          if(bulb){
            const fit=meshyFurniture.hasModel(node)?ofInteriorOverlay(item.itemDefinitionId):null;
            if(item.itemDefinitionId==='floorlamp.arc')bulb.setLocalScale(...(fit?.bulbScale||[.20,.16,.20]));
            bulb.enabled=light.light.enabled;
          }
        }
      }
      if(MOUNTED_LIGHTS[item.itemDefinitionId]){
        const light=node.findByName('C3 mounted lamp light');
        if(light?.light){
          light.light.enabled=litIds.has(item.instanceId);
          const bulb=light.findByName('C3 mounted bulb');
          if(bulb){
            const fit=meshyFurniture.hasModel(node)?ofInteriorOverlay(item.itemDefinitionId):null;
            if(item.itemDefinitionId==='sconce.leaf'){
              bulb.setLocalPosition(...(fit?.bulbs[0]||[0,0,0]));
              bulb.setLocalScale(...(fit?.bulbScale||[.11,.11,.11]));
              const second=light.findByName('C3 mounted bulb second');
              if(second){
                if(fit){second.setLocalPosition(...fit.bulbs[1]);second.setLocalScale(...fit.bulbScale);}
                second.enabled=Boolean(fit&&light.light.enabled);
              }
            }
            bulb.enabled=light.light.enabled;
          }
        }
      }
      if(item.prefabId==='easel'){
        const painter=activeResidentEntries(game).map(([,actor])=>actor).find(actor=>
          actor.action?.id==='paint'&&actor.action.targetInstanceId===item.instanceId);
        const activeAction=painter?.action;
        // Finished paintings live in independent H5a artwork entities.
        const contentId=activeAction?.contentId;
        const stage=activeAction?.phase==='using'
          ?Math.min(6,1+Math.floor(6*activeAction.elapsed/ACTIONS.paint.duration))
          :0;
        const seed=painter?.activitySession?.sessionId
          ?paintingSeedFromSession(painter.activitySession.sessionId):0;
        easelPaint.get(node)?.(contentId,seed,stage);
        continue;
      }
      if(!['dresser','wardrobe','mirror'].includes(item.prefabId))continue;
      if(item.itemDefinitionId==='mirror.oval'){
        const glint=node.findByName('F4E mirror highlight');
        const fit=meshyFurniture.hasModel(node)?ofInteriorOverlay(item.itemDefinitionId):null;
        glint?.setLocalPosition(0,1.36,fit?.glintZ??-.16);
      }
      const utilityUsers=residentIdsForSimulation(game).map(id=>getActor(game,id)?.action);
      const storageProfile=meshyFurnitureSpec(item.itemDefinitionId)?.articulation;
      const weight=Math.max(0,...residentIdsForSimulation(game).map(id=>
        storageInspectionState(getActor(game,id)?.action,item.instanceId,storageProfile)?.amount??
        furnitureUseWeight(getActor(game,id)?.action,item.instanceId)));
      // Procedural door animation is only for genuinely unavailable GLBs.
      // Fused cabinet meshes need qualified, named native parts; never swap.
      if(item.prefabId!=='mirror'){
        meshyFurniture.setFixtureMotion(node,weight);
        if(meshyFurniture.hasModel(node))continue;
      }
      const reposition=(part,dx=0,dz=0)=>{
        if(!part)return;
        let base=f4eOriginalPositions.get(part);
        if(!base){const p=part.getLocalPosition();
          base={x:p.x,y:p.y,z:p.z};f4eOriginalPositions.set(part,base);}
        part.setLocalPosition(base.x+dx,base.y,base.z+dz);
      };
      if(item.prefabId==='dresser'){
        const sku=furnitureProduct(item.itemDefinitionId)?.modelKey;
        if(sku==='dresser.reed')for(const desc of storageProfile?.parts??[]){
          // The same declared part selection drives the old fallback names.
          if(desc.stationary)continue;
          const i=desc.name.match(/^drawer-([0-2])$/)?.[1];
          if(i===undefined)continue;
          reposition(node.findByName('SKU dresser.reed dresser drawer '+i),desc.translation[0]*weight,desc.translation[2]*weight);
          reposition(node.findByName('SKU dresser.reed drawer pull '+i),desc.translation[0]*weight,desc.translation[2]*weight);
        }
        if(sku==='dresser.arch')for(const sign of [-1,1]){
          const side=sign===-1?'-0.41':'0.41';
          for(const name of ['arched door ','arched door arch '])
            reposition(node.findByName('SKU dresser.arch '+name+side),
              sign*.17*weight,-.15*weight);
          const handle=sign===-1?'-0.12':'0.12';
          reposition(node.findByName('SKU dresser.arch arched brass knob '+handle),
            sign*.17*weight,-.15*weight);
        }
      }else if(item.prefabId==='wardrobe'){
        const sku=furnitureProduct(item.itemDefinitionId)?.modelKey;
        if(sku==='wardrobe.classic')for(const sign of [-1,1]){
          const side=sign===-1?'-0.41':'0.41';
          reposition(node.findByName('SKU wardrobe.classic carved wardrobe door '+side),
            sign*.36*weight,-.13*weight);
          const handle=sign===-1?'-0.11':'0.11';
          reposition(node.findByName('SKU wardrobe.classic long brass handle '+handle),
            sign*.36*weight,-.13*weight);
        }
        if(sku==='wardrobe.open'){
          for(let i=0;i<3;i++)reposition(
            node.findByName('SKU wardrobe.open hanging garment '+i),
            0,-.21*weight);
          for(let i=0;i<2;i++)reposition(
            node.findByName('SKU wardrobe.open folded basket '+i),
            0,-.26*weight);
        }
      }else{
        const glint=node.findByName('F4E mirror highlight');
        if(glint){glint.enabled=weight>.008;
          if(glint.enabled){
            const speech=utilityUsers.some(action=>action?.id==='mirror'&&
              action.mirrorPractice===true&&action.phase==='using'&&action.targetInstanceId===item.instanceId);
            // Object-only feedback, not a new character animation or rig.
            glint.setLocalPosition(speech?Math.sin(effectTime*2.5)*.18*weight:0,
              speech?1.36:1.36+Math.sin(effectTime*1.7)*.16*weight,-.16);
            glint.setLocalScale(speech?.28+.13*weight:.12+.09*weight,
              speech?.12+.09*weight:.28+.13*weight,.026);
          }
        }
      }
    }
    // Shared late render writer: both actor bases and actual moving part
    // are current. Tests only observe its receipt, never manipulate joints.
    const storageOwners=new Set();
    for(const id of residentIdsForSimulation(game)){
      const actor=getActor(game,id),action=actor?.action,rig=storageRigFor(id);
      storageReachPreview.prepare(rig);
      if(action?.phase!=='using'||!['dresser','wardrobe'].includes(action.id))continue;
      const item=resolveActionFurniture(game.world,action.id,action.targetInstanceId),spec=item&&meshyFurnitureSpec(item.itemDefinitionId);
      const phase=item&&storageInspectionState(action,item.instanceId,spec?.articulation);
      if(!phase||phase.phase==='idle'||!spec.articulation.parts.some(p=>p.handles?.some(h=>h.status==='grasp-preview'||h.status==='grasp-qualified')))continue;
      const fixture=decorNodes.get(item.instanceId);
      storageOwners.add(id);
      storageReachPreview.apply(id,rig,fixture,phase,meshyFurniture.fixtureContactFrame(fixture),amount=>meshyFurniture.fixtureContactFrame(fixture,amount),spec.articulation.bodyClearance,actor.position);
    }
    storageReachPreview.retain(storageOwners);
    // A TV only plays while one of its OWN watchers is actually using it.
    // Each instance keeps its own small procedural screen and no video files.
    for(const item of game.world.furniture.instances){
      if(item.prefabId!=='tv'||item.location!=='home')continue;
      const program=decorNodes.get(item.instanceId)?.findByName('tv program');
      if(!program)continue;
      const addressedTv=liveAddressedTv(game);
      const frame=tvScreenFrame(residentIdsForSimulation(game).map(id=>getActor(game,id)),item.instanceId,effectTime,
        game.socialAction||(addressedTv?{phase:'using',shared:{mode:'leisure',choiceId:'tv',tvConsent:true,tvPlan:addressedTv}}:null));
      // The tagged screen is independent of the TV/console GLB.
      program.enabled=frame.on;
      if(!frame.on)continue;
      const sport=sportsTvFrame(game,item.instanceId,game.minutes);
      if(!sport){program.render.material=[M.mint,M.blue,M.peach][frame.frame];continue;}
      let screen=sportsTvTextures.get(item.instanceId);
      if(!screen){
        const canvas=document.createElement('canvas');canvas.width=512;canvas.height=312;
        const texture=new pc.Texture(app.graphicsDevice,{
          width:canvas.width,height:canvas.height,mipmaps:false,
          minFilter:pc.FILTER_LINEAR,magFilter:pc.FILTER_LINEAR
        });
        const material=new pc.StandardMaterial();
        material.diffuse=new pc.Color(1,1,1);material.diffuseMap=texture;
        material.emissive=new pc.Color(1,1,1);
        material.emissiveMap=texture;material.emissiveIntensity=.85;
        material.update();
        screen={canvas,texture,material,frameKey:''};
        sportsTvTextures.set(item.instanceId,screen);
      }
      const frameKey=sport.matchId+'@'+Math.floor(sport.elapsed);
      if(screen.frameKey!==frameKey){
        const context=screen.canvas.getContext('2d');
        if(context&&paintSportsTv(context,sport,512,312)){
          screen.texture.setSource(screen.canvas);
          screen.frameKey=frameKey;
        }
      }
      program.render.material=screen.material;
    }
    // Independently animate blankets on the actual sleeping bed, not the original.
    const quiltStart=perf?performance.now():0;
    for(const item of game.world.furniture.instances){
      if(item.prefabId!=='bed'||item.location!=='home')continue;
      const node=decorNodes.get(item.instanceId);
      if(!node)continue;
      const beddingProgress={left:0,right:0};
      for(const slot of ['left','right']){
        const progress=Math.max(...HOUSEHOLD_IDS.map(id=>
          bedVisualTargets[id]===item.instanceId&&bedStates[id].slot===slot
            ?bedStates[id].progress:0),...residentCasSceneIds(game).map(id=>{const care=casCareFrames.get(id);return care?.kind==='bed'&&care.targetId===item.instanceId&&care.slot===slot?care.progress:0;}));
        beddingProgress[slot]=progress;
        const quilt=bedBeddingPose(progress),bx=BED_SLOTS[slot].x,unfold=Math.max(0,quilt.depth-.45);
        const casId=residentCasSceneIds(game).find(id=>{const c=casCareFrames.get(id);return c?.kind==='bed'&&c.targetId===item.instanceId&&c.slot===slot;});
        const casCare=casId?casCareFrames.get(casId):null;
        const quiltSample=casCare?{id:casId,progress:casCare.progress,sleepSeconds:casCare.sleepSeconds,
          exiting:!!casCare.exiting,paused:game.paused,now:performance.now()}:null;
        const adaptive=meshyFurniture.setCasBedCover(node,slot,unfold,
          unfold>0&&casId&&a5World?()=>{
            if(perf)perf.quiltUpdates++;
            return a5World.sleepCoverPoints(casId,node);
          }:null,quiltSample);
        const body=item.instanceId==='home-bed-1'
          ?quilts[slot].body:node.findByName('duvet '+slot);
        const trim=item.instanceId==='home-bed-1'
          ?quilts[slot].trim:node.findByName('duvet trim '+slot);
        for(const part of [body,trim]){
          if(!part)continue;
          if(adaptive&&part.enabled){casQuiltHidden.add(part);part.enabled=false;}
          else if(!adaptive&&casQuiltHidden.has(part)){casQuiltHidden.delete(part);part.enabled=true;}
        }
        if(meshyFurniture.setBedCover(node,slot,adaptive?0:unfold)||adaptive)continue;
        if(!body||!trim)continue;
        if(casId&&unfold===0){
          const folded=CAS_FOLDED_BEDDING;
          body.setLocalPosition(bx+2.62,folded.y,folded.z);
          body.setLocalScale(1.02,folded.height,folded.depth);
          trim.setLocalPosition(bx+2.62,folded.trimY,folded.trimZ);
        }else{
          body.setLocalPosition(bx+2.62,quilt.y,quilt.z+1.425);
          body.setLocalScale(1.02,.15,quilt.depth);
          trim.setLocalPosition(bx+2.62,quilt.y+.09,quilt.trimZ+1.425);
        }
      }
      meshyFurniture.setBedPresentation(node,beddingProgress);
    }
    if(perf)perf.quilt=performance.now()-quiltStart;
    const extraFridge=residentCasSceneIds(game).map(id=>a5WorldMotion(game,id,getActor(game,id))?.special).find(s=>s?.kind==='fridge');
    const activeFridge=alexFridge||miraFridge||extraFridge?.frame;
    fridgeOpen=activeFridge?activeFridge.doorOpen:closeFridgeDoor(fridgeOpen,frameAnimDt);
    meshyFurniture.setFixtureMotion(decorNodes.get('home-fridge-1'),fridgeOpen);
    const extraCare=[...casCareFrames.values()];
    const extraShower=extraCare.find(c=>c?.kind==='shower'),extraToilet=extraCare.find(c=>c?.kind==='toilet');
    const shower=alexShower||miraShower||extraShower?.frame;
    const leaving=alexShower?useId!=='shower':miraShower?miraUseId!=='shower':false;
    const door=shower?(leaving?Math.sin(Math.PI*shower.progress):
      Math.min(1,shower.progress/.05,Math.max(0,(.28-shower.progress)/.06))):0;
    meshyFurniture.setFixtureMotion(decorNodes.get('home-shower-1'),door);
    meshyFurniture.setFixtureMotion(decorNodes.get('home-toilet-1'),
      (alexToilet||miraToilet||extraToilet?.frame)?.flush?1:0);
    fridgeHinge.setLocalEulerAngles(0,FRIDGE_LAYOUT.doorAngle*fridgeOpen,0);
    const shelfFood=activeFridge?.shelfFood||0;
    fridgeFood.enabled=shelfFood>.012;
    if(fridgeFood.enabled)fridgeFood.setLocalScale(.20*shelfFood,.18*shelfFood,.20*shelfFood);
    // The private resident is never rendered: the screen is opaque from ALL
    // viewpoints, even when camera is rotating during the shower.
    showerPrivacy.enabled=Boolean(alexShower?.privacy||miraShower?.privacy||extraShower?.private);
    toiletPrivacy.enabled=Boolean(alexToilet?.privacy||miraToilet?.privacy||extraToilet?.private);
    const waterOn=Boolean(alexShower?.water||miraShower?.water||extraShower?.frame?.water);
    for(let i=0;i<showerDrops.length;i++){
      const drop=showerDrops[i];
      drop.enabled=waterOn;
      if(drop.enabled){
        const t=(effectTime*.8+i*.17)%1;
        drop.setLocalPosition(-4.28+(i%5)*.22-showerOrigin.x,2.13-t*1.8,
          3.25+(i%2)*.035-showerOrigin.z);
      }
    }
    // An event is generated by the simulation only when the response happened.
    // UI markers are ephemeral, head anchored, and deliberately never saved.
    if(feedbackRoot!==game){
      reactionBadges.clear();feedbackRoot=game;
      socialFlashLeft=0;$('social-result').hidden=true;
    }
    // One-time receipts only, emitted AFTER a real social response. The
    // transient strip never grants relationship points or replays old events.
    const reactions=consumeSocialReactions(game);
    reactionBadges.show(reactions);
    const newest=reactions.at(-1);
    const report=newest&&!showerStates[newest.responderId]?.active
      ?socialReactionInsight(newest,getActorName):null;
    if(report){
      $('social-result-title').textContent=report.title;
      $('social-result-detail').textContent=report.description;
      $('social-result').setAttribute('aria-label',report.accessible);
      $('social-result').dataset.outcome=report.outcome;
      socialFlashLeft=4.1;
    }
    socialFlashLeft=Math.max(0,socialFlashLeft-Math.min(dt,.06));
    const optionalOpen=insightOpen||viewPopover.isOpen()||queueVisible||socialContextVisible||
      Boolean(socialMenuCategory)||sharedPicker||conversationTopicPicker||
      branchPicker||selected!==null||!$('mind-panel').hidden;
    const layers=insightLayerPolicy({
      required:dialogueNeedsDecision(game),optionalOpen,
      feedbackActive:socialFlashLeft>0
    });
    $('social-result').hidden=!layers.showFeedback;
    reactionBadges.update({dt,paused:game.paused||furnishMode,pc,camera,canvas,
      rigs:reactionRigs,
      visible:{alex:alexPresent&&!showerStates.alex.active&&!toiletStates.alex.active&&
          workPresenceView(residentWorkPhase(game,'alex')).overlayVisible,
        mira:miraPresent&&!showerStates.mira.active&&!toiletStates.mira.active&&
          workPresenceView(residentWorkPhase(game,'mira')).overlayVisible}});
    // A persistent ORIGINAL orbit belongs only to the selected resident;
    // social response icons take priority, and privacy must not leak position.
    // Two lightweight screen-space glyphs follow the existing animated head.
    for(const id of HOUSEHOLD_IDS){
      const el=sleepZzz[id],actor=getActor(game,id);
      const rig=reactionRigs[id],head=rig?.head||rig?.avatar;
      const shown=Boolean(sceneActor(id))&&sleepZzzVisible(actor,residentAwayAtWork(game,id)||
        furnishMode||buildMode||outdoorMode||showerStates[id]?.active||
        toiletStates[id]?.active);
      if(!shown||!head?.getPosition){el.hidden=true;continue;}
      projectSleepZzz(el,head,rig?.head?.getPosition ? .56:2.20);
    }

    // Apply scene colors after the authoritative fixed-step clock tick.
    // No visual time advancement while paused, hidden or in Build/Furnish.
    const daylight=dayNightRenderer.update(game.calendar,game.minutes);
    worldColorProfile.update(daylight.normalizedDaylight);
    currentOutdoorDaylight=daylight;syncOutdoorLights(daylight);
    uiTimer+=dt;autosaveTime+=dt;
    if(uiTimer>.14){
      uiTimer=0;
      const t=readableTime(game.minutes);
      const date=calendarAt(game.calendar,game.minutes);
      $('day-label').textContent=formatCalendarDay(date);
      calendarUI.tick();
      $('calendar-anchor-toggle').title=formatCalendarDay(date,{includeYear:true})+' · День '+date.gameDay+' · открыть календарь и события';
      $('time-label').textContent=t.time;
      $('light-phase-label').textContent=daylight.phaseLabel;
      const current=getActor(game,activeHudResident());
      $('resident-name').textContent=hudName();
      if(independentRuntime()||!HOUSEHOLD_IDS.includes(activeHudResident()))renderCasDetails();
      updateFamilyBalance();
      updateCareerHud(); // Live earned wages while shift is progressing.
      if(independentRuntime()&&!sceneActor(mindInspectResident))mindInspectResident=activeHudResident();
      const skill=getSkillDefinition(HOBBY_SKILLS,READING_SKILL_ID);
      const readingActor=getActor(game,mindInspectResident);
      const currentXP=readingActor.skills?.xpById?.[READING_SKILL_ID]||0;
      const level=currentSkillLevel(readingActor.skills,HOBBY_SKILLS,READING_SKILL_ID);
      const nextXP=skill.xpThresholds[level]??skill.xpThresholds.at(-1);
      $('mind-reading-skill').textContent='Литературная эрудиция · уровень '+level+
        '/'+skill.maxLevel+' · '+Math.floor(currentXP)+' / '+nextXP+' опыта'+
        (readingActor.action?.id==='hobby'&&readingActor.action.phase==='using'?' · 📖 читает':'');
      if(!$('reading-content-field').hidden)updateReadingContentChoice();
      renderSkillsTab(false);
      if(!$('mind-panel').hidden&&mindTab==='overview'){
         renderLearnedInterests($('mind-learned-interests'),mindInspectResident);
         renderPersonalAspiration($('mind-aspiration-card'),mindInspectResident);
       }
      refreshOpportunityMark();
       if(!$('mind-panel').hidden&&mindTab==='opportunities')refreshOpportunities($('mind-opportunities-tab'),mindInspectResident);
       if(!$('mind-panel').hidden&&mindTab==='biography')renderBiography($('mind-biography-tab'),game,mindInspectResident);
      if(!independentRuntime()){
      const relation=game.relationship;
      $('relationship-value').textContent=Math.round(relation.affinity)+'/100';
      $('relationship-label').textContent=relationshipLabel(relation.affinity);
      $('relationship-bar').style.width=relation.affinity+'%';
      $('social-partner').textContent=game.selectedSim==='alex'?'Мирой':'Алексом';
      // Categories stay clickable while another task runs: clicks only queue.
      // Friendship options unlock by progression, not exposed numeric gauges.
      const busy=Boolean(game.socialAction);
      for(const kind of Object.keys(SOCIAL_ACTIONS))$(kind+'-btn').disabled=busy;
      $('conversation-btn').disabled=false;
      $('humor-btn').disabled=false;
      $('shared-btn').disabled=false;
      $('romance-btn').disabled=false;
      $('conflict-btn').disabled=false;
      $('branch-btn').disabled=false; // hidden debug entry only
      const branchStatus=relationSummary(game.socialGraph,game.selectedSim,
        game.selectedSim==='alex'?'mira':'alex');
      const friendshipLocked=branchStatus.friendship==='none';
      $('friendship-btn').disabled=false; // tapping a lock explains it accessibly
      $('friendship-btn').setAttribute('aria-disabled',String(friendshipLocked));
      $('friendship-btn').textContent=friendshipLocked?'Дружба · 🔒':'Дружба';
      $('relationship-branch').textContent=branchStatus.label;
      $('romance-status').textContent=romanceStatus(game.socialGraph,game.selectedSim,
        game.selectedSim==='alex'?'mira':'alex');
      $('romance-depth').textContent=romanceLoveDescription(game.socialGraph,
        game.selectedSim,game.selectedSim==='alex'?'mira':'alex');
      $('romance-climate').textContent=romanceClimate(game.socialGraph,
        game.selectedSim,game.selectedSim==='alex'?'mira':'alex',game.minutes).label;
      }
      if(socialMenuCategory)renderSocialMenu(false);
      renderPauseButton();
      renderQueuePanel(false);
      if(branchPicker||game.socialAction?.branchAction||!$('branch-panel').hidden)
        renderBranchPanel(false);
      if(conversationTopicPicker||activeConversationAction(game)||!$('conversation-panel').hidden)
        renderConversationPanel(false);
      if(sharedPicker||game.socialAction?.shared||!$('shared-panel').hidden)
        renderSharedPanel(false);
      const needNames={hunger:'Сытость',energy:'Энергия',hygiene:'Гигиена',
        fun:'Досуг',social:'Общение',bladder:'Туалет'};
      const needTrends=needTrendTracker.observe(game,{paused:game.paused||furnishMode||buildMode||outdoorMode,nowMs:performance.now()});
      const urgent=NEEDS.map(need=>({need,value:Math.round(current.needs[need])}))
        .filter(item=>item.value<55).sort((a,b)=>a.value-b.value).slice(0,2);
      $('urgent-needs').textContent=urgent.length
        ?urgent.map(item=>needNames[item.need]+' '+item.value).join(' · ')
        :'Потребности в норме';
      $('urgent-needs').dataset.critical=String(urgent.some(item=>item.value<30));
      for(const need of NEEDS){
        const val=Math.round(current.needs[need]);
        const band=needPresentation(val);
        const bar=$('bar-'+need);
        bar.style.width=val+'%';
        bar.style.background=band.color;
        const line=bar.closest('.need');
        line.dataset.level=band.id;
        const trend=needTrends[activeHudResident()]?.[need]||{symbol:'',direction:'idle',visible:false,label:''};
        const arrow=$('trend-'+need);
        arrow.textContent=trend.symbol;
        arrow.dataset.direction=trend.direction;
        arrow.title=trend.visible?trend.label:'';
        line.dataset.trend=trend.direction;
        line.setAttribute('aria-label',needNames[need]+' '+val+' из 100'+
          (trend.visible?'. '+trend.label:''));
        $('value-'+need).textContent=val;
      }
      const moodView=moodPresentation(current,game.world);
      const moodTrack=$('mood-overview');
      moodTrack.setAttribute('aria-valuenow',String(moodView.value));
      moodTrack.setAttribute('aria-valuetext',current.mind.mood.label+' — '+moodView.description);
      moodTrack.dataset.level=moodView.id;
      $('mood-overview-title').textContent=current.mind.mood.label;
      $('mood-overview-value').textContent=moodView.value+'/100';
      $('mood-overview-bar').style.width=moodView.value+'%';
      $('mood-overview-bar').style.background=moodView.color;
      $('mood-overview-reason').textContent=moodView.description;
      if(insightOpen)renderInsightPanel(false);
      $('mood-orbit').style.setProperty('--mood-tone',moodView.color);
      $('mood-label').textContent=current.mind.mood.label;
      const wish=current.mind.wish && WISHES[current.mind.wish.id];
      const wishTarget=current.mind.wish?.targetInstanceId;
      const wishFeature=wishTarget&&game.world.outdoors?.features?.find(f=>
        f.instanceId===wishTarget);
      const wishPlot=wishFeature&&OUTDOOR_CATALOG[wishFeature.itemId];
      const wishName=wish?wish.label+(wishPlot?' · '+wishPlot.name:''):null;
      $('wish-label').textContent=wish ? wish.symbol+' Хочет: '+wishName : 'Думает о будущем';
      if(!independentRuntime()){
      const mindCurrent=getActor(game,mindInspectResident);
      const card=characterCardSnapshot(mindCurrent,{name:getActorName(mindInspectResident),world:game.world});
      const moodCard=moodPresentation(mindCurrent,game.world);
      const wishCard=mindCurrent.mind.wish&&WISHES[mindCurrent.mind.wish.id];
      const wishTargetCard=mindCurrent.mind.wish?.targetInstanceId;
      const featureCard=wishTargetCard&&game.world.outdoors?.features?.find(f=>f.instanceId===wishTargetCard);
      const plotCard=featureCard&&OUTDOOR_CATALOG[featureCard.itemId];
      $('mind-mood-label').textContent=card.mood+' · '+mindCurrent.mind.mood.value+'/100';
      $('mind-mood-bar').style.width=mindCurrent.mind.mood.value+'%';
      $('mind-mood-bar').style.background=moodCard.color;
      $('mind-mood-reasons').textContent=moodCard.description;
      $('mind-primary-need').textContent=card.primaryNeed;
      $('mind-cause').textContent=card.reasons.join(' · ');
      $('mind-wish-label').textContent=wishCard
        ?wishCard.label+(plotCard?' · '+plotCard.name:''):'Сейчас нет конкретного желания';
      $('wish-do-btn').disabled=mindInspectResident!==game.selectedSim||!wishCard||
        Boolean(wishTargetCard&&!gardenWishCommand(game,mindInspectResident))||
        Boolean(mindCurrent.mind.wish?.id==='pool.swim'&&
          !poolWishCommand(game,mindInspectResident));
      $('mind-wish-note').textContent=mindInspectResident===game.selectedSim
        ?'Нажатие добавит действие в личную очередь'
        :'Только просмотр · команды остаются у '+selectedName();
      $('mind-action-current').textContent=activeTaskLabel(mindInspectResident)||
        mindCurrent.event||'Свободное время';
      const mindFuture=pendingActions(game.actionQueues,mindInspectResident);
      $('mind-action-next').textContent=mindFuture.length
        ?taskLabel({...mindFuture[0],residentId:mindInspectResident})+
          (mindFuture.length>1?' · ещё '+(mindFuture.length-1):'')
        :'Очередь пуста';
      if (!$('mind-panel').hidden) {
        const feelings=visibleEmotions(mindCurrent.mind,mindCurrent.minutes,mindCurrent.personality).slice(0,3);
        $('mind-emotions').textContent=feelings.length
          ?feelings.map(e=>e.icon+' '+e.label+' · '+e.intensity+'/100 · '+e.cause+
            ' · ещё '+Math.ceil(e.remaining)+' игр. мин.').join('\n')
          :'Сейчас нет сильных переживаний';
        const perspective=getPerspective(game,mindInspectResident);
        const branch=relationSummary(game.socialGraph,mindInspectResident,
          mindInspectResident==='alex'?'mira':'alex');
        $('mind-relation-stage').textContent='Ваша связь: '+branch.label;
        $('mind-relation-name').textContent='К '+getActorName(mindInspectResident==='alex'?'mira':'alex');
        for(const axis of ['friendship','trust','tension']){
          const value=Math.round(perspective[axis]);
          $('mind-relation-'+axis).textContent=value+'/100';
          $('mind-relation-'+axis+'-bar').style.width=value+'%';
        }
        const sentiments=latestSentiments(perspective,2);
        $('mind-sentiments').textContent=sentiments.length
          ?sentiments.map(item=>'• '+item.label+' · '+readableTime(item.at).day).join('\n')
          :'Общих событий пока мало';
        // Long-lived story events belong to the directed graph, not the
        // short (12-item) personal mood log or the old affinity bar.
        const otherId=mindInspectResident==='alex'?'mira':'alex';
        const memoryPair=getPair(game.socialGraph,mindInspectResident,otherId);
        const dynamic=pairDynamic(memoryPair,mindInspectResident,game.minutes);
        $('mind-dynamic').textContent=dynamic.label+' · '+dynamic.description;
        const episodes=latestEpisodes(memoryPair,mindInspectResident,game.minutes,3);
        const unresolved=episodeContext(game.socialGraph,mindInspectResident,otherId,game.minutes);
        $('mind-episodes').textContent=episodes.length
          ?episodes.map(item=>'• '+item.label+' · '+readableTime(item.at).day).join('\n')+
            (unresolved.unresolved?'\n• Доверие ещё восстанавливается':'')
          :'Пока нет значимых совместных событий';
        const learned=socialKnowledgeNotes(game.socialGraph,mindInspectResident,otherId,4);
        $('mind-discovery-person').textContent='О '+getActorName(otherId);
        $('mind-discovery').textContent=learned.length
          ?learned.map(item=>'• '+item.text).join('\n')
          :'Пока не узнал(а) предпочтения собеседника';
        const cues=socialCommunicationNotes(game.socialGraph,mindInspectResident,otherId,3);
        $('mind-social-cues').textContent=cues.length
          ?cues.map(item=>'• '+item.text).join('\n')
          :'Пока не замечено особенностей общения';
        const list=$('mind-memories');
        list.replaceChildren();
        const memories=mindCurrent.mind.memories.slice(-4).reverse();
        for (const entry of memories) {
          const li=document.createElement('li');
          li.textContent=(entry.fulfilled?'★ ':'• ')+MEMORY_TEXT[entry.id]+' · '+readableTime(entry.at).day;
          list.appendChild(li);
        }
        if (!memories.length) {
          const li=document.createElement('li');li.textContent='Пока всё впереди';list.appendChild(li);
        }
      }
      } // Legacy two-person card; independent identities use the shared resident panel.
      renderPauseButton(); // Includes the mandatory dialogue hold, not just manual pause.
      timeUI.renderSpeed(householdSpeed.read(game,{blocked:!frameActive}));
      // Live plan is now the single source of HUD status, not a second stale label.
      renderPlanPeek();
      // Labels are optional and keyed by the exact installed instance.
      // No DOM allocation or projection while the preference is disabled.
      if(itemLabelsVisible){
        const targets=furnitureLabelTargets(game.world,META);
        syncFurnitureMarkers(targets);
        for(const target of targets){
          const el=markers.get(target.instanceId);
          const worldPoint=new pc.Vec3(target.x,target.y,target.z);
          const p=camera.camera.worldToScreen(worldPoint);
          const pointInView=camera.camera.viewMatrix.transformPoint(worldPoint);
          el.hidden=pointInView.z>=0||p.x<0||p.x>canvas.clientWidth||
            p.y<85||p.y>canvas.clientHeight-116;
          if(el.hidden)continue;
          const half=Math.min(el.offsetWidth/2+4,canvas.clientWidth/2);
          el.style.left=Math.max(half,Math.min(canvas.clientWidth-half,p.x))+'px';
          el.style.top=p.y+'px';
        }
      }
    }
    if(autosaveTime>8){autosaveTime=0;if(!casCreation?.isOpen())save(true);}
    if(perf){
      perf.sleepers=0;perf.near=false;
      for(const care of casCareFrames.values())if(care.kind==='bed'&&care.sleeping&&!care.exiting){
        perf.sleepers++;
        if(care.pose&&Math.hypot(view.centerX-care.pose.x,view.centerZ-care.pose.z)<3)perf.near=true;
      }
      perf.paused=!frameActive;perf.speed=game.speed;perf.pitch=view.pitch;perf.distance=view.distance;
      perf.end=performance.now();perf.update=perf.end-perf.start;
    }
  });
  loadingProgress.finish('scene');
  loadingProgress.finish('interface');
  // The first actual PlayCanvas postrender event is evidence of a WebGL frame.
  app.once('postrender',()=>loadingProgress.finish('frame'));
  app.start();
  // An 18-second limit applies to optional model requests only. Never
  // manufacture a successful 3D frame from a wall-clock timer.
  const startupRecoveryButton=(id,reason)=>{
    const button=document.createElement('button');button.type='button';button.id=id;button.className='startup-retry';
    button.textContent='Восстановить сохранение';
    button.addEventListener('click',()=>saveRecoveryUI.open({reason,message:'Мир не загрузился. Запись остановлена; можно скачать доступные данные или восстановить сохранение.'}));
    return button;
  };
  const loadingWatchdog=setTimeout(()=>{
    if(graphicsRestartRequired||restoreReloadPending||loadingAborted||!saveWriteLease)return;
    if(loadingProgress.snapshot().completed<loadingProgress.snapshot().total){
      if(!loadingProgress.requiredReady()){
        loadingAborted=true;
        console.error('WebGL frame startup timed out');
        const el=$('loading');
        el.replaceChildren();
        const heading=document.createElement('strong');
        heading.textContent='3D не отвечает';
        const hint=document.createElement('span');
        hint.textContent='Нет готового кадра WebGL. Сохранение не изменено. Попробуй снова.';
        const retry=document.createElement('button');
        retry.type='button';retry.id='startup-retry';retry.className='startup-retry';
        retry.textContent='Повторить';
        retry.addEventListener('click',()=>window.location.reload());
        el.append(heading,hint,retry,startupRecoveryButton('startup-recovery-open','required-frame-unavailable'));
        return;
      }
      console.warn('Optional 3D models timed out; keeping procedural fallbacks');
      loadingProgress.failUnresolved({onlyOptional:true});
    }
  },18000);
  // CAS is a real startup stage, not an optional legacy placeholder.
  async function awaitCasStartup(){
    if(graphicsRestartRequired||restoreReloadPending||loadingAborted||!saveWriteLease)return false;
    if(!casStartupIds.length)return true;
    const started=performance.now(),list=$('loading-stages'),row=document.createElement('li');row.dataset.stage='cas-residents';row.dataset.status='pending';list.append(row);
    $('loading-count').textContent=loadingProgress.snapshot().total+' / '+(loadingProgress.snapshot().total+1);
    $('loading-bar').style.width=(loadingProgress.snapshot().total/(loadingProgress.snapshot().total+1)*100)+'%';
    for(;;){
      if(graphicsRestartRequired||restoreReloadPending||loadingAborted||!saveWriteLease)return false;
      const stats=a5World?.stats()||[],ready=casStartupIds.filter(id=>stats.some(r=>r.id===id&&r.status==='ready'&&r.bones===104&&(!residentScenePose(game,id)||getActor(game,id)?.action||r.visible&&!r.fallback))).length;
      const current=[...casStartupAssets.values()].find(d=>!['done','cached','error'].includes(d.state));
      const detail=current?' · '+current.key.split('/').pop()+(current.total?' · '+(current.loaded/1048576).toFixed(2)+' / '+(current.total/1048576).toFixed(2)+' МБ':''):'';
      row.textContent='Загружаем новых жителей: '+ready+' / '+casStartupIds.length+detail;
      $('loading-status').textContent=row.textContent;
      if(ready===casStartupIds.length){row.dataset.status='ready';$('loading-count').textContent=(loadingProgress.snapshot().total+1)+' / '+(loadingProgress.snapshot().total+1);$('loading-bar').style.width='100%';return true;}
      const failed=stats.find(r=>r.status==='failed');
      const error=a5WorldInitError||(failed?(failed.error||'Неизвестная ошибка сборки модели'):null);
      if(error||performance.now()-started>240000){
        console.warn('CAS_STARTUP_BLOCKED',error||'timeout',stats.map(r=>({id:r.id,status:r.status,error:r.error})));
        row.dataset.status='fallback';row.textContent='Не удалось подготовить 3D новых жителей. Сохранение не изменено.';
        $('loading-status').textContent=row.textContent;
        const panel=document.createElement('section');panel.id='cas-startup-recovery';panel.className='cas-startup-recovery';
        // Never put actionable buttons into the clipped flex-row stage list.
        const diagnostic=document.createElement('p');diagnostic.id='cas-startup-diagnostic';
        const clean=value=>String(value??'').replace(/[\r\n]+/g,' ').slice(0,200);
        const assetErrors=[...casStartupAssets.values()].filter(d=>d.state==='error').slice(-3).map(d=>clean(d.key));
        const code=clean(error||'CAS startup timeout');
        diagnostic.textContent='Причина: '+code+(assetErrors.length?' · '+assetErrors.join(', '):'');
        const retry=document.createElement('button');retry.type='button';retry.id='cas-startup-retry';retry.className='startup-retry';retry.textContent='Повторить без кеша';
        retry.addEventListener('click',()=>{const url=new URL(location.href);url.searchParams.set('cas-recovery','network');location.replace(url.href)});
        const recover=startupRecoveryButton('cas-startup-recovery-open','required-cas-unavailable');
        panel.append(diagnostic,retry,recover);list.hidden=true;$('loading').classList.add('cas-startup-failed');$('loading').append(panel);
        return false;
      }
      await new Promise(resolve=>setTimeout(resolve,200));
    }
  }
  void loadingProgress.wait().then(async()=>{
    clearTimeout(loadingWatchdog);
    if(graphicsRestartRequired||restoreReloadPending||!saveWriteLease||loadingAborted||!loadingProgress.requiredReady())return;
    const casReady=await awaitCasStartup();
    if(!casReady){pendingCityMigration=null;loadingAborted=true;return;}
    if(graphicsRestartRequired||restoreReloadPending||loadingAborted||!saveWriteLease)return;
    if(casReady&&r91Candidate&&casStartupIds.length){
      $('loading-status').textContent='Подготавливаем портреты жителей…';
      let timer;try{await Promise.race([activePortraits.pump(casStartupIds),new Promise(resolve=>{timer=setTimeout(resolve,5000)})]);}catch(e){console.warn('CAS_PORTRAIT_STARTUP',String(e))}finally{clearTimeout(timer);}
    }
    if(graphicsRestartRequired||restoreReloadPending||loadingAborted||!saveWriteLease)return;
    casStartupPending=false;window.removeEventListener('cas-world-asset-progress',onCasStartupAsset);
    if(casReady&&new URLSearchParams(location.search).has('cas-recovery')){const url=new URL(location.href);url.searchParams.delete('cas-recovery');history.replaceState(null,'',url.href);}
    // C cutover is prepared from the original durable capture. Required 3D
    // must succeed first; neither boot decoration nor elapsed loading time
    // can become the migration authority.
    if(casReady&&pendingCityMigration){
      const proposal=pendingCityMigration;pendingCityMigration=null;
      const migrated=commitCityMigration(proposal,{expectedRuntimeRoot:game});
      cityRecoveryWitness=migrated.recoveryWitness??migrated.witness??cityRecoveryWitness;
      if(migrated.ok){
        independentStorageSession?.retire?.();retireOwnerReadForReload();
        retireSaveLease();window.location.reload();return;
      }
      if(migrated.recoveryRequired||!['unchanged','not-attempted'].includes(migrated.writeState)){
        markOwnerStorageLocked();independentStorageSession?.lock();
        $('loading').hidden=true;
        saveRecoveryUI.open({reason:migrated.reason||'migration-unconfirmed'});
        return;
      }
      // Only a genuinely unchanged refusal keeps this same native writer.
    }
    // Render the selected native root synchronously. The first throttled UI
    // frame may arrive after readiness has already dismissed loading.
    const initialDate=calendarAt(game.calendar,game.minutes);
    $('day-label').textContent=formatCalendarDay(initialDate);
    $('calendar-anchor-toggle').title=formatCalendarDay(initialDate,{includeYear:true})+' · День '+initialDate.gameDay+' · открыть календарь и события';
    $('time-label').textContent=readableTime(game.minutes).time;
    renderPauseButton();timeUI.renderSpeed(game.speed);updateAutoButton();
    bootReadyToSave=true;
    if(mobR4QA){
      if(!casReady||!independentStorageSession.verify()||!save(true)){
        lockIndependentStorage();toast('Реестр: запись не допущена, исходное сохранение не изменено');
      }
    }
    if(world03Activation&&casReady&&canWriteGameSave()&&!boundWriteUncertain&&!spatialContext(game)&&neighborhoodTopology.ok&&mobR4QA&&!mobDiagnostic&&independentStorageSession?.format==='city'){
      let candidateScene=null,cutoverStarted=false;
      try{
        candidateScene=createNeighborhoodScene({pc,app,topology:neighborhoodTopology});
        // Preflight the genuine destination resource builder before upgrading.
        const sample=neighborhoodTopology.art.find(a=>a.style==='interior');
        const staged=candidateScene.prepare({kind:'lot',lotId:sample.id});
        if(!staged.ok)throw Error(staged.reason);
        candidateScene.cancel(staged.token);
        const captured=captureCityMigration(saveStorage,{
          sourceKey:SAVE_KEY,key:registryReleaseKey,lease:citySaveLease,catalog:neighborhoodTopology.catalog,mapping:neighborhoodTopology.mapping,
          spatial:neighborhoodTopology.spatial,legacyCatalog:neighborhoodTopology.legacyCatalog,expectedRuntimeRoot:game
        });
        const prepared=captured.ok?prepareCityMigration(captured.capture):captured;
        cutoverStarted=prepared.ok;
        const migrated=prepared.ok?commitCityMigration(prepared.proposal,{expectedRuntimeRoot:game}):prepared;
        cityRecoveryWitness=migrated.recoveryWitness??migrated.witness??cityRecoveryWitness;
        if(migrated.ok){
          independentStorageSession.retire();retireOwnerReadForReload();retireSaveLease();window.location.reload();return;
        }
        if(migrated.recoveryRequired||!['unchanged','not-attempted'].includes(migrated.writeState)){markOwnerStorageLocked();independentStorageSession.lock();$('loading').hidden=true;saveRecoveryUI.open({reason:migrated.reason||'migration-unconfirmed'});return;}
        console.warn('WORLD03_CUTOVER',migrated.reason);
      }catch(error){
        if(cutoverStarted){fenceUncertainBoundWrite();$('loading').hidden=true;return;}
        console.warn('WORLD03_SCENE',error);
      }
      finally{candidateScene?.dispose();}
    }
    if(saveStorageLocked)toast('Сейв не удалось загрузить — запись заблокирована для защиты данных');
    else tryEnableArtMarket();
    if(calendarNeedsPersistence||billsNeedsPersistence)save(true);
    ownerReader.adopt();
    $('loading').hidden=true;
    // Missing portraits of away/sleeping/private residents are retried only
    // when their real model becomes eligible, never every render frame.
    if(r91Candidate&&casStartupIds.length)window.setInterval(()=>{if(bootReadyToSave&&!document.hidden&&!restoreReloadPending&&!casCreation?.isOpen())void activePortraits.pump(residentCasSceneIds(game)).catch(e=>console.warn('CAS_PORTRAIT_RETRY',String(e)));},2000);
    let seen='done';
    try{seen=localStorage.getItem(UI_TOUR_STORAGE_KEY);}
    catch{seen='done';/* Private mode never blocks loading. */}
    if(shouldShowTour(seen)&&!dialogueNeedsDecision(game))openTour();
    const modelFallback=loadingProgress.stages().some(stage=>
      (stage.id==='alex'||stage.id==='mira')&&stage.status==='fallback');
    toast(!casReady?'3D новых жителей недоступно — можно повторить загрузку':modelFallback
      ? 'Часть 3D-моделей недоступна — включены старые облики'
      : 'Коснись жителя или мебели · МЕТКИ — названия предметов',{record:modelFallback});
  });
}

let loadingAborted=false;
void (async()=>{
  if(!saveWriteLease)throw new Error('save-lease-'+saveLeaseAdmission);
  if(mobR4QA&&(mobStartupError||!independentStorageSession?.verify()))throw new Error('MOB QA: '+(mobStartupError||'exclusive storage lock unavailable'));
  // Cache registration can return false: plain HTTP requests remain valid.
  const cacheReady=await Promise.race([
    registerModelCache().then(Boolean).catch(()=>false),
    new Promise(resolve=>setTimeout(()=>resolve(false),3500))
  ]);
  if(!saveWriteLease)return;
  loadingProgress.finish('cache',cacheReady);
  await boot();
})().catch(error=>{
  loadingAborted=true;pendingCityMigration=null;
  console.error('Блин’С startup failed',error);
  const el=$('loading');
  el.replaceChildren();
  const heading=document.createElement('strong');
  heading.textContent=!saveWriteLease?'Сохранение недоступно':'3D не запустился';
  const hint=document.createElement('span');
  hint.textContent=!saveWriteLease?(saveLeaseAdmission==='busy'?'Игра открыта в другой вкладке. Закрой её и нажми «Повторить».':'Браузер не предоставил безопасное право записи. Открой игру в Safari и попробуй снова.'):'Мир не загрузился. Существующее сохранение не изменено. Проверь Safari и попробуй снова.';
  const details=document.createElement('small');
  details.className='startup-error-details';
  details.textContent=String(error?.message||error).slice(0,170);
  const retry=document.createElement('button');
  retry.type='button';retry.id='startup-retry';retry.className='startup-retry';
  retry.textContent='Повторить';
  // No save(true) here: pagehide/visibility autosave is gated until ready.
  retry.addEventListener('click',()=>window.location.reload());
  const recover=document.createElement('button');recover.type='button';recover.id='startup-recovery-open';recover.className='startup-retry';
  recover.textContent='Восстановить сохранение';
  recover.addEventListener('click',()=>saveRecoveryUI.open({reason:!saveWriteLease?'save-lease-unavailable':'required-startup-failed',message:'Мир не загрузился. Запись остановлена; можно скачать доступные данные или восстановить сохранение.'}));
  el.append(heading,hint,details,retry,recover);
  if(readGraphicsPreference(saveStorage,location.search)==='webgpu'){
    const safe=document.createElement('button');safe.type='button';safe.id='startup-webgl2';safe.className='startup-retry';safe.textContent='Запустить в WebGL2';
    safe.addEventListener('click',()=>recoverGraphicsMode({storage:saveStorage,href:location.href,
      beforeNavigate:()=>{retireOwnerReadForReload();independentStorageSession?.retire?.();retireSaveLease();},navigate:href=>restartGraphicsPage(location,href)}));
    el.append(safe);
  }
});

} // end of successfully selected native/city authority initialization
