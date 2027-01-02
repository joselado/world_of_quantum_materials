# Code Map

Living reference for **where things live in the code**, companion to `DESIGN.md`
(mechanics/content) and `STYLE.md` (visual look). Those two answer "what should this do" and
"what should this look like"; this one answers "which file, which function, which existing
pattern to reuse" -- so a future session can implement a new feature without re-reading the
whole `game/src/` tree first. Edit this in place as the code changes; if something below goes
stale, fix it rather than leaving it wrong.

## File tree

```
game/src/
  main.ts                    Phaser game config, scene list, boot order; installCanvasRenderer(),
                               the vector installs (graphicsCache, arcs.ts's and shapes.ts's
                               arc steps)
                               and the Text installs (crispText, displayScale, gameFont, plates,
                               translatedText, and textOnce after all that wraps
                               `updateText`) before the game exists; chooseRenderer() -- Canvas when the only
                               WebGL is a software rasterizer, ?renderer=webgl|canvas to pin one;
                               the game created once loadGameFont(), loadStoredLanguage() and editionFromAddress() settle, then
                               followDisplayScale(), ?scale=N|auto to pin it
  config/
    screen.ts                 CANVAS_W/CANVAS_H (854x480, 16:9) -- single source of truth for
                                 the game's canvas size, read directly by main.ts's GameConfig
                                 and BattleScene.ts's FIELD_W/FIELD_H alias, re-exported from
                                 art/perspective.ts for every scene/panel that already imports
                                 its canvas size from there
  scenes/
    TitleScene.ts             Asks for the language once (askLanguage). Loads save -> registry, paints art/fxTextures.ts's FX textures
                                 once at boot, title showcase crystals, "Continue"/"New Game" -> Hub,
                                 Story Mode / Superposition Mode picker; framed by the finished
                                 star network (art/stars.ts, drawn faint across the top, redrawn
                                 per frame in update() for its twinkle) and the all-worlds
                                 Qumatuomi map as a large cut plate behind the name and the
                                 buttons (art/qumatuomiMap.ts's drawQumatuomiPlate, built once
                                 at create() outside the rebuilt content container)
    HubScene.ts                World 0, static room, up to 9 stations: 2 that always exist
                                 (Qumatex/Door -- door label/click and the Enter *key* all
                                 go through enterWorld(): the exact world/position mapState holds, via
                                 doorTarget() -> resumeWorld() -> canResumeWorld(), labeled
                                 with the destination's own name (materials.ts's worldName);
                                 with nothing to resume, a fresh map on
                                 highestUnlockedWorld() in Story Mode, World 1 in
                                 Superposition Mode)
                                 plus up to 7 reference/settings stations (Moves/Stats/Abilities/
                                 Tutorial/Story/Settings/Title Screen, panels/hubStations.ts's
                                 LAB_STATIONS -- Abilities filtered out until a first passive
                                 is learned or the current form carries a built-in one, a
                                 hybrid's Hybrid Aura).
                                 Progress autosaves, so the room has no save station of its own.
                                 Every met guardian also stands in the room as their own
                                 clickable avatar (spawnGuardianAvatars/guardianSlot, see "Lab
                                 stations and settings" below). No crystal render anywhere in
                                 the room except the player's own (addStation builds every
                                 station as a plate on the one console panel, with a small
                                 art/labMotifs.ts icon inside it)
    OverworldScene.ts          Per-world walkable map: movement, encounters, rival gate, shared
                                 dialogue/panel infrastructure (addDialogueButton(At),
                                 addQuestionButton, renderPagedButtons, renderFarewellFooter)
                                 every panels/ file uses.
                                 Enter goes straight to the Hub (leaveTo('Hub')) -- no
                                 in-world menu
    overworld/                 The corridor's ground plane and air, split out of OverworldScene
                                 (see "Overworld terrain rendering" below). Plain functions taking
                                 a per-frame render context, holding no scene state, the same
                                 shape battle/hud.ts uses
      projection.ts            The active grid dimensions (gridW()/gridH(), set by
                                 OverworldScene via setActiveGridDims() from the grid it is
                                 about to draw -- read as accessors, not constants, because the
                                 Settings station's world-size knob builds a bigger or smaller
                                 grid out of the same tiles) plus SKYLINE_Y, the row where the
                                 land ends and the sky begins, and the camera constants
                                 (TILE_SCALE, LANE_CLIP; COUNTRY_TILES, how far the country
                                 goes on, and FARTHEST_TILES, how far off a landmark is seen,
                                 with farOrderOf()/farDepthAt(), the place of a distance in
                                 the depth buffer, and NEAR_PART/FAR_PART, the halves of it;
                                 KEPT_TILES, how far the rows of the kept land are drawn;
                                 DRAW_DISTANCE_TILES, how far those of the level land, the guardian, the rival and
                                 the signs are drawn; SIGHT_TILES, how far a wild crystal or a
                                 pickup is seen, which OverworldScene's
                                 respawn placement stays beyond; CAMERA_BACK_TILES) plus projectTile(),
                                 projectStanding()/projectInto()
                                 (the ground point with no clamp at the
                                 camera's plane) and
                                 laneClipAt(), and `frame`, the
                                 edges of what is painted. The one place the camera pullback is applied
      sky.ts                   The painted sky's placement (drawSky, with the Winding Borders'
                                 racing clouds) and the per-frame atmosphere: drawSkyLife (stars and
                                 sky motifs, behind the landmarks), drawSkylineMist,
                                 drawPassAperture (the light through an open pass), the air over
                                 level ground (addGroundAir),
                                 hazeTarget/skylineAir/routeShare/forwardHazeBlend and the
                                 HazeView/AtmosphereView contexts they read, and drawSeaMist: the
                                 mist on the skyline of the open sea
      sea.ts                   Sea: the calm sea at the two shores, one FastGraphics with the sheet
                                 and its lights (see "The two shores")
      worldsEnd.ts             WorldsEnd: the map of the worlds and the ten nodes round it, in the
                                 open place at the end of World 10 (see "The open place at the end
                                 of World 10")
      farLand.ts               The parts of the overworld that are pictures: addSky, addNextSky,
                                 addHorizon (the landmarks of this world and the next, each at its
                                 own place on the map and on the land there, and the banks of
                                 mist between them), addFrameShade.
                                 Each painted once into a texture
      touchControls.ts         createTouchPad() -- the four on-screen walking arrows in the
                                 world's bottom-left corner. Built only when the Settings station's Touch
                                 Controls row resolves to on (see "Touch, and what makes the
                                 game playable on a phone" below)
      terrain/
        types.ts               TerrainKind/OffPathKind/TerrainTile/TerrainPlan, the
                                 TerrainView render context, and the AccentTile/AccentDraw
                                 contract every off-path material is written against
        plan.ts                buildTerrainPlan(TerrainSource) -- the camera-independent read of
                                 the grid: per-tile terrain, farEdgeRow, and the contour trace
        relief.ts              buildRelief(), the height of the land at every tile corner, one
                                 landform per world; setRelief()/riseAt(), how far a ground point
                                 is moved up the screen
        paint.ts               drawTerrain(TerrainView) -- one frame of the land, either as the
                                 rows the graphics card keeps (drawKeptLand) or drawn whole on a
                                 level plane (drawLevelLand); drawBackdrop(), what lies behind
                                 the far country
        farGround.ts           addFarGround()/drawFarGround(), the country past the rows as one
                                 surface of larger pieces, out to COUNTRY_TILES
        landMesh.ts            LandLayer, the drawing object that keeps rows of land in the card's
                                 memory and projects them there; LandWriter, which collects a
                                 row's triangles; the order of what lies over what
        landRows.ts            Builds those rows from the plan, ahead of their time, and records
                                 what stands on them from the materials
        ground.ts              layOnLand(), which lays what is drawn on every frame over the
                                 height of the land; fillRow(), a strip of level ground
        rowColor.ts            rowGround()/groundColors()/floorColor(), the colours of a row's
                                 ground and road, for both ways of drawing
        variety.ts             varietyOf(), which of a limited number of different objects a tile
                                 carries
        bank.ts                BANKS, the height and colours of the step at the walkable ground's
                                 edge; facesOf(contour), the edge cut into faces with their light;
                                 drawBank(), its side on the level land
        border.ts              borderAt()/borderKind(), how much of a row belongs to the
                                 neighbouring world near a pass, and which world's material a tile
                                 there carries
        borders.ts             buildPhaseBorders()/drawPhaseBorders(), the lit line where two
                                 bulk phases touch with no walkable seam (world 3's shape)
        standing.ts            standingPoint()/outOfFrame()/standingLayer() -- the one ground
                                 point a standing object is placed and sized by, whether any
                                 of it is in the frame, and which layer it is drawn into
                                 (the standing layer, or see-through over the player's
                                 crystal); and the wind
        color.ts               groundFog(depthRatio), how much air lies over the ground at a
                                 distance: the one curve all of the terrain reads
        decoration.ts          decorateTile(), the per-biome floor motif, and
                                 GROUND_MOTIFS_ENABLED, the default-off switch that decides
                                 whether the walkable floor draws one at all
        materials/             One module per off-path material behind a dispatcher (see
                                 "Off-path terrain materials" below): rock.ts, forest.ts,
                                 palms.ts, deadFloor.ts, charged.ts, ice.ts, coast.ts,
                                 canyon.ts, lakes.ts, consuming.ts; what several share or
                                 one is built from: pools.ts (the liquids), sea.ts, crag.ts,
                                 heath.ts, bog.ts (moments, reeds and mist of the lakes); and index.ts's
                                 TERRAIN_MATERIALS table (each material's flat part,
                                 standing part and cast shadow, and how the kept land builds them)
    panels/                    One file per guardian's panel UI (see "Guardian panels" below),
                                 e.g. noether.ts's showNoetherShop(), sklodowskaCurie.ts's
                                 showSklodowskaCuriePanel(), anderson.ts's showAndersonPanel(),
                                 plus overlook.ts's showOverlookPanel(), the one panel here that
                                 belongs to a place rather than a guardian: the map at
                                 the end of World 10, whose first page leads on to the next epoch
                                 and whose second one resets a beaten rival, mapBand.ts's
                                 showMapBand(), the low panel over that map which the finale panel
                                 and the first page are --
                                 guardianHeader.ts's renderGuardianHeader() is the large-portrait-
                                 plus-opening-line block all of them (and showGuardianLore) open
                                 with,
                                 scrim.ts is what an open panel does to the screen behind it
                                 (addScrim, the dark layer under a panel, and PanelChrome, which
                                 also stands the HUD down and keeps the qumatessence counter
                                 above a guardian's panel, clear of what it lays out -- see
                                 "Panel/dialogue UI" below),
                                 tunableMoveShop.ts's hostableClasses() is the shared filter
                                 landau.ts and sklodowskaCurie.ts list as the entries under
                                 whichever of their moves is open in their own two-level left
                                 column (Skłodowska-Curie's own
                                 per-class-unlock pricing is different enough from Landau's flat
                                 one-time move purchase that each panel still formats/prices its
                                 own rows, see "Guardians" below), listDetail.ts's
                                 renderListColumn()/listDetailColumns()/fitListLabel()/
                                 carriedMoveRowLabel()/insertColumnDivider()/renderDetailCrystalHeader()/
                                 renderMoveDetailHeader()/renderSelfBuffMoveDetailHeader()/
                                 renderCloudDetailHeader()/renderPassiveDetailHeader()/
                                 renderStatusAndConfirm()/destroyPanel() is the
                                 shared detail-pane scaffolding (STYLE.md's "List+detail panels") --
                                 renderListColumn/listDetailColumns back the paginated-left-column
                                 shape HubScene's own Qumatex panel, dresselhaus.ts/anderson.ts
                                 (host-pick step only)/majorana.ts (both pick-a-crystal steps),
                                 noether.ts (both sections of its two-level column)/kondo.ts,
                                 landau.ts/sklodowskaCurie.ts (two rows each, one per fixed move),
                                 bloch.ts (its own destination table, whose right side is the
                                 persistent Qumatuomi map, art/qumatuomiMap.ts, rather than a
                                 per-selection detail pane), and overlook.ts (its page of the
                                 rivals, laid out the same way) all use.
                                 Every one of these panels' own
                                 "which crystal"/"which move"/"which world" detail pane opens
                                 through -- renderDetailCrystalHeader for a crystal-plus-name
                                 header, renderMoveDetailHeader for a looping centered
                                 attack-effect-plus-name one, renderSelfBuffMoveDetailHeader for
                                 the same idea over a rendered player crystal
                                 (kondo.ts's own self-buff moves, and feynman.ts when the row
                                 being leveled is one of them --
                                 see "Kondo in the overworld" in STYLE.md and
                                 art/moveEffectPreview.ts, above) -- and closes through
                                 renderStatusAndConfirm, the shared cost/status-line-plus-confirm-
                                 button tail. destroyPanel() is the shared teardown every panel
                                 rebuild runs before calling showXPanel again (art/crystals.ts's
                                 killTweensDeep over the whole container, then destroy). And
                                 hubStations.ts holds the
                                 Lab's own six reference/settings stations (see "Lab stations and
                                 settings" below) -- taking scene: HubScene instead of
                                 scene: GuardianPanelHost, since HubScene is their only caller
    BattleScene.ts             Turn-based battle: move menu, damage/turn resolution, attack
                                 effects, log, end-of-battle summary; the arena camera's
                                 pull-back for an Ultimate (pullBack, with splitCameras/
                                 mergeCameras running a HUD camera over the zoomed arena camera
                                 by the arena tag, ARENA_ZOOM_OUT/ULTIMATE_PULL_BACK_MS/
                                 ULTIMATE_PULL_IN_MS), the overscan the arena's painting covers
                                 for it (OVERSCAN_X/Y, ARENA_X0/ARENA_W), arena() (tags a world
                                 object; the frame shade is left untagged so it frames the screen)
                                 and ultimateStage() (the arena corner a meteor comes in
                                 from, set just under the turn-order row's own bottom edge, and
                                 the floor a nova gathers from, handed to playAttackEffect);
                                 setScrim (the dark layer under the question, stage and
                                 closing-summary panels, panels/scrim.ts's addScrim)
    battle/
      arenaLand.ts             addArenaLand(), the land of the arena: the place on the map where
                                 the fight started, drawn once by the overworld's own renderer
                                 into a clearing; readyArena(), which works it out while the
                                 panel before the fight is read; ArenaPlace, and somePlace() for
                                 a fight without a map; arenaCamera(), where a fight is seen from
      arenaZoom.ts             ARENA_ZOOM, how many times larger the land is in a fight than on
                                 the road, by world size
      rise.ts                  The camera's way back from a fight to the road: poseAt() (where it is
                                 at a share of the way), RISE_FROM and RISE_MS
      hud.ts                   Battle-screen layout, split out of BattleScene: the rails/positions/
                                 sizing constants every battle element is placed from (LEFT/RIGHT/
                                 TOP/BOTTOM_RAIL, PLAYER_POS/OPPONENT_POS/BOSS_OPPONENT_POS, the
                                 measured *_HEAD_RISE/*_FOOT_DROP painted-art offsets for the wild,
                                 the player, the golem and the finale's two later forms
                                 (MODEL_*/SMOKE_*), BOSS_GROUND_LIFT, the OpponentIcon kind
                                 drawTurnPreview dispatches the opponent's icon on, HP-bar
                                 dims, MENU_*, TURN_PREVIEW_*, LOG_*), plus the HUD pieces that
                                 are pure geometry: makeGauge (a bar that slides and leaves the
                                 lost part pale for a moment), drawNameplate (one floating name-over-bar plate,
                                 the player and every wild), drawBossBar (a rival's wide name-over-bar
                                 banner on the top rail; both return the same Nameplate shape, whose
                                 setHp owns the fill's width) and drawTurnPreview (the "Turns" icon
                                 row, with turnPreviewBottom for whatever has to stay clear
                                 below it). Plain
                                 functions taking the scene, holding no battle state, the same shape
                                 panels/hubStations.ts uses. The move menu stays in BattleScene --
                                 it reads/writes that scene's paging + turn-lock state and wires up
                                 move buttons, so it's battle behaviour with a layout, not layout
  world/
    mapgen.ts                  generateWorldMap(gridW, gridH, start, world, scale?, playerType?) -- dispatches
                                  to generators/world<N>.ts by world number (world 10 additionally by
                                  playerType, see generators/world10.ts), then runs the passes common
                                  to all ten, in this order: openGlade (two headlands close the
                                  guardian's row except a round clearing, so the returned `mid` is a true
                                  articulation point -- invariant B), narrowGoalPass/openStartMouth/
                                  carryEntryRoad (the ground narrows into a pass at the goal, opens out
                                  of the same pass at the start, and runs on behind it), tidyGround
                                  (closes what is left too thin to walk on), the shape's own `punch`,
                                  closeDeadEnds (`generators/roads.ts`)
                                  and `finish` where it has them (below), isSound (the rules every map
                                  keeps), and furnish: deriveRows/scatterTokens (encounter-row sampling
                                  + qumatessence placement, computed from the final walkable grid's own
                                  start-connected component (reachableGround) rather than
                                  something each generator handles itself, and kept out of both
                                  passes via passZoneRows -- a network-shaped world can carry
                                  branches the headlands severed from the route, and nothing is
                                  ever placed on ground the player cannot walk to). A shape that
                                  fails (goal not reached, a way around the guardian, a single tile
                                  outside the pass rows and the guardian's that cuts the route, or
                                  `punch` or `finish` answering false, or roads unlike what
                                  keepsWalk asks) is rolled again up to MAX_ATTEMPTS times
                                  (MIRROR_ATTEMPTS in World 10), then generateFallbackWorld gives the plain
                                  corridor, console.error-ing rather than throwing -- generation
                                  is randomized and runs on every world entry, so a bad roll shouldn't
                                  crash the scene. The corridor is held to the same rules: one that
                                  fails is rolled again with less wind in it, down to a straight one.
                                  `scale` is the WorldScale every generator
                                  multiplies its own lengths by -- an explicit parameter rather
                                  than module state, so one process can generate at several sizes,
                                  which is what lets scripts/mapgen-check.mjs prove both invariants
                                  at every size the Settings station offers
    wilds.ts                   keepsWayOpen(walkable, taken, tile) -- whether the open ground stays in
                                  one piece when a wild takes this tile. No ground is narrower than
                                  two tiles, so one wild never closes a way, but two can
    generators/
      shared.ts                 WorldScale (worldScale(factor)/scaleOfGrid(gridH) and its tiles(n, min)
                                  helper: the one place a world-size factor turns into tiles, flooring
                                  at MIN_SEGMENT_WIDTH so a scaled width can never fall under
                                  invariant A -- a generator writes its lengths through it and its
                                  counts/periods around it, see DESIGN.md §2),
                                  GeneratedMap and the grid types, grid helpers
                                  (makeGrid/makeNumberGrid/makeColorGrid/shuffled/clamp/inBounds;
                                  flatGround, the walkable grid as one flat array with a border, which
                                  every search below runs on),
                                  the shores: meander (a smooth random curve), shoreline (slow bends
                                  carrying smaller bights) and groundBands/paintBands, the field of a
                                  world as one band per row whose two shores wind each on its own,
                                  the island toolkit, for a world that paints a wide field and then
                                  punches its own impassable features into it:
                                    roomFor/placeIsland -- a Room is where an island may lie, with its
                                                      clearance from everything impassable;
                                                      placeIsland punches one at a random place that has
                                                      room and that the world accepts, or answers null
                                                      so that the world can offer something smaller
                                    blobIsland     -- an island as nature leaves one, longer than wide,
                                                      turned, with an uneven rim; its `core` is the
                                                      largest disc that lies wholly inside
                                    discIsland     -- a filled disc, centre first, for a hole that is
                                                      round by its physics (a vortex pit)
                                    punchIslands   -- a fixed list of candidates, each punched where it
                                                      fits, for world2.ts's palms on their lattice
                                    closeNotches   -- fills the notches in an island's rim, so no gap
                                                      thinner than two tiles is left beside it
                                  Two islands cannot stand closer than their own radii plus the
                                  clearance: asking for a denser scatter yields islands that reject
                                  each other, not more islands. A core goes into `featureCores` as a
                                  FeatureCore, a GridPoint plus the radius it was punched at (0 for a
                                  single tile such as a palm),
                                  landmarkOnRow (picks goal/mid on the widest run of the finished
                                  floor, a little off its middle),
                                  carveRoad/nearestWalkable/nearestWalkableOnRow
                                  (splicing a fixed point into a network-shaped layout that doesn't
                                  already touch it, world3.ts), the invariant-B primitives
                                  (openGlade, with gladeHalf/gladeWidth/inGlade
                                  for the clearing's size, reachable, verifyChokepoint) mapgen.ts runs centrally,
                                  invariant A's (unavoidableTiles: every tile no route can avoid, in one
                                  pass over the grid),
                                  reachableGround (the start-connected walkable component every placer
                                  draws its candidates from),
                                  detourGround (the ground that costs a detour to visit, where
                                  pickups belong, measured in steps walked),
                                  and the pass (narrowGoalPass/openStartMouth/carryEntryRoad/
                                  passZoneRows; a shape may say in `ends` how fast its ground opens
                                  from a pass and in `headlands` how far those at the guardian grow) that
                                  makes world N's entry the same geography as world N-1's exit
      roads.ts                   partings(walkable, from, to, least, scale) -- how many islands between two
                                  landmarks can be passed on either side without walking back -- and
                                  longestStraight(map), the share of the way one held key covers. The
                                  readings by which the worlds with a figure of this kind roll a map again (`finish`) --
                                  keepsWalk(map, world, scale), which holds every world to its row of WALKS: the least
                                  number of roads, how much longer the longest is than the shortest, the steps and the
                                  deepest pocket, the same readings as mapgen-check.mjs's ROAD_WORLDS -- and
                                  closeDeadEnds(map, scale), which every map goes through: ground behind a
                                  mouth that leads nowhere is closed down to a bay, and what is a single
                                  tile wide with it. Each world lays
                                  its own figure, and nothing here draws an outline
      fallback.ts                generateFallbackMap() -- the plain wide wandering corridor with no
                                  per-world motif of its own; mapgen.ts's retry-exhausted fallback
      world1.ts .. world10.ts    One file per world's own generator (GeneratedMap: walkable/start/goal/
                                  mid/regionColor/biomeOverride/featureCores, and optionally `domains`,
                                  `network`, `punch` and `finish`), each implementing that
                                  world's own
                                  course-topic motif -- see DESIGN.md §2's per-world table for what each
                                  one is. world10.ts dispatches to whichever of world1-8's own generator
                                  matches the player's current Material.type (data/materials.ts's
                                  getPlayerMaterial), re-triggered live by OverworldScene.applyPlayerForm
                                  whenever the player transmutes/fuses while standing in World 10,
                                  while a World 10 map in progress keeps the form it was laid out
                                  for (SavedMapState.form), which OverworldScene.ts's
                                  mapFitsForm() compares with the form of the trip back out
                                  (mirrorsAlike()).
                                  Every type has its shape (mirroredWorld()); a crystal without one gets World 2's.
                                  mapgen.ts then folds the finished map into its mirror image
                                  (mirrorImage()), and one with no image worth walking is rolled again.
                                  `network` (Worlds 3 and 7) tells the shared passes that its
                                  ground already leads into them. `punch` places the shape's
                                  features (palms, vortex pits, lagoons, lakes,
                                  vacancies) once the passes have shaped the ground, so a feature keeps
                                  its clearance against the ground as it is walked and no pass cuts into
                                  it; it answers false when a feature the shape cannot be without found
                                  no room, so a Vortex Glacier can never roll a map with no vortex.
                                  `finish` is a shape's own last step on the finished grid, for what
                                  it says about its tiles. Both travel with the shape, so World 10
                                  runs them for whatever it borrows: world6.ts's finishWorld6Map
                                  settles the sea, world7.ts's keepsNetwork rejects a map whose lanes
                                  have run into one road, and world3.ts's finishWorld3Map gives every
                                  impassable tile the tint of its phase (`domains`, a phase id per
                                  blocked tile and -1 on walkable ground, which scripts/mapgen-check.mjs reads as well), clears every
                                  walkable one, and assigns the invariants. A phase
                                  is one connected piece of a domain (bulkPhases), so a road
                                  through a domain has two phases beside it, and behind the throat of
                                  a pass the domain is parted by a border that runs on from the end of
                                  the road. It takes from
                                  the finished grid which phases face each other across a seam
                                  (facingDomains) and finds by backtracking an assignment in which
                                  no such pair shares an invariant (invariantsFor: 0 to 2, and 3
                                  only where those are not enough; the invariant is the spin Chern
                                  number). DOMAIN_PALETTE holds three
                                  tints per invariant, and invariantOfTint reads the invariant back
                                  out of a tint for materials/deadFloor.ts's slabs
  art/
    perspective.ts             Pseudo-3D projection (lane/depth from the camera -> screen point); re-exports
                                  CANVAS_W/CANVAS_H from config/screen.ts since every
                                  scene/panel that needs the canvas size already imports it
                                  from here
    biomes.ts                  Per-world visual skin (sky colours, off-path ground, path, decoration,
                                  fog, the ground's light (for the guide's pictures) and the
                                  crystals' rim light, cloud drift, wallTheme)
    skyPainting.ts             paintSky(), every world's sky as a canvas painting, and
                                  skyFoot(world), the colour the sky has on
                                  the skyline; for the overworld (farLand.ts) and the arena
    landmarks.ts               The large things that stand far away on each world's land:
                                  paintLandmark() paints one, landmarksOf() says where they stand
    clouds.ts                  drawCloud(g, x, y, shape, scale, sky) -- five cloud shapes, for the
                                  Winding Borders' drifting sky
    horizons.ts                What is animated on a skyline: DISTANT_SKIES[w], the
                                  neighbour's motif near the pass, and OVERHEAD_SKIES[w], the motif
                                  of the world stood in
    trees.ts                   The Mean Fields' tree sprite (world 1's `forest` material)
    shapes.ts                  ellipseSteps(w, h) -- how many points to draw an ellipse with,
                                 bucketed by its on-screen size; fillOval(g, x, y, w, h) and
                                 fillDot(g, x, y, r) -- a filled ellipse/circle at that point
                                 count, in place of Phaser's fixed 32-point fillEllipse and
                                 ~100-segment fillCircle; fillPolygon(g, pts) -- a filled
                                 polygon: two triangles for the four-point case, the point
                                 list's own stored triangulation (TriangulatedPoints.tris,
                                 from triangulate(pts)) where it carries one; earcut(pts) --
                                 the triangulator's own answer for a polygon that crosses
                                 itself, to be kept rather than asked for on every frame;
                                 fillPlacedPolygon(g, outline, x, y, scale) -- a stored
                                 outline filled moved and scaled; fillConvex(g, pts)
                                 -- a convex shape as a fan; fillStar(g, pts) -- one whose
                                 every corner is seen from its middle, as a fan about it; roundedRectPoints/fillRoundedRect/
                                 strokeRoundedRect -- a rounded rect at a radius-sized corner
                                 count (see "Ellipse tessellation" and "Filled shapes and the
                                 triangulator" below); installArcSteps() -- every circle shape
                                 (`scene.add.circle`) at arcs.ts's segment count;
                                 strokeArc(g, x, y, r, start, end, anticlockwise) -- a stroked
                                 arc as a polyline at that count, under either renderer
    arcs.ts                    how many segments anything round is drawn with: circleSteps(r)/
                                 arcSteps(r, sweep) -- the fewest within 0.05 px of the true
                                 circle, between eight and Phaser's hundred a full turn;
                                 eachArcPoint(...) -- the points of an arc at that count;
                                 installGraphicsArcs() -- under WebGL every Graphics' `arc`
                                 (so fillCircle, strokeCircle, Phaser's rounded rects) lays
                                 those points down as lineTos in place of Phaser's fixed
                                 hundred, except while the line is wider than 2;
                                 setSizedArcs(on) -- the switch a comparison flips
    fastGraphics.ts            addFastGraphics(scene)/FastGraphics -- a Graphics for art that
                                 is cleared and drawn again every frame (what moves on the
                                 overworld's terrain, World 10's reflection): each drawing call
                                 writes finished triangles into a
                                 vertex array, with a plain Graphics' tessellation, and a frame is
                                 one block copy into the batch (see "Vectors are tessellated
                                 once" below). Its `bend` hook moves every vertex as it is
                                 written, which lays the drawing over the height of the land
    graphicsCache.ts           installGraphicsCache() -- every other Graphics and every path
                                 shape (Arc, Ellipse, Polygon, Star, Triangle, Curve) keeps
                                 the triangles Phaser made for it for as long as it does not
                                 change, and renders by carrying them through its matrix
    airPipeline.ts             airPipeline(scene), mixAir(image, color, share) --
                                 images with a share of the air's colour mixed into them, for
                                 the last Lab; farAirPipeline(scene), mixFarAir(image, color,
                                 share, ahead) -- the same for what stands in the far country,
                                 which nearer land hides (the landmarks, the mist, the Lab's
                                 far instruments). makeAirPipelines(game) makes both when the
                                 game is ready (main.ts), since a pipeline cannot be made
                                 while the graphics context is lost
    bake.ts                    bakeLayers(scene, key, layers, region) -- flattens painted-once
                                 Graphics into one DynamicTexture (painted at BAKE_SUPERSAMPLE and
                                 averaged down to 1:1, even-sized, on a whole pixel) shown by one
                                 Image in the first layer's slot, and freed with that Image; the
                                 layers stay hidden in place and repaint it on RESTORE_WEBGL. See
                                 "Painted-once art is baked" below. setBakeOutputScale(scale)
                                 tells it the display scale (displayScale.ts; 1 at the canvas's
                                 own size), each bake keeps the whole number of texels per game
                                 pixel that scale needs, and a standing bake whose number
                                 changed is repainted. A
                                 scratch texture over SCRATCH_TEXEL_BUDGET (the arena at three
                                 texels per game pixel) is skipped and the bake painted direct,
                                 except at a scale pinned from the URL (liftScratchTexelBudget),
                                 where a capture script is the one waiting
    displayScale.ts            installDisplayScale()/followDisplayScale(game, options) -- the
                                 frame drawn with the display's own pixels instead of stretched
                                 up from 854x480: the drawing buffer follows the size the canvas
                                 is shown at, WebGL's viewport and scissor are scaled while the
                                 screen is the target, every Text is rasterized at the scale
                                 rounded up and every bake near it (see "Drawn at the display's
                                 resolution" below)
    canvasRenderer.ts          installCanvasRenderer() -- what Phaser's Canvas renderer is taught
                                 so it draws the game as WebGL does: a Graphics renderer that reads
                                 fillGradientStyle in full and fills gradient rects/triangles by
                                 WebGL's own interpolation, fills runs of opaque same-colour
                                 triangles as one path and grows large ones half a pixel (so tile
                                 seams close), tinted copies of textures for tinted sprites,
                                 tile sprites and particles, and geometry masks that clip an
                                 object inside a container and keep the union of all their
                                 shapes. See "Two renderers" below
    contours.ts                Smoothed walkable/impassable boundary geometry in tile space --
                                  per-tile ground outline, the edge with its normals, rim light, and
                                  the seams between two grounds (World 9's patches) --
                                  built once per world-state by OverworldScene's cached terrain
                                  pass and only projected per frame
    steps.ts                   Steps, work that rests after each of its steps; allOf() does all of it
                                  at once, and sliceOf() is what such work may take of a frame
    crystalHabits.ts            crystalShape(variant, size, stretch, rotation) -- each habit as
                                  facets with a tone and an outline, plain geometry: the one place
                                  a CrystalVariant becomes a shape
    crystalPaint.ts             paintCrystal(ctx, shape, color, finish) -- how a crystal is painted on
                                  a canvas: facets, bevels, reflection bands, a sheet's lattice points,
                                  the world's rim light, the outline. For crystals.ts and golem/cut.ts
    answerAuras.ts              addAnswerAura(scene, crystal, right) -- the fire around the player's
                                  crystal after a right or a wrong answer: a film of 32 frames
                                  painted once per colour (makeHeat, startFilm), and its sparks;
                                  paintAnswerFiresAhead() -- paints both films while the question is
                                  read (see "Painted ahead" below)
    crystals.ts                 makeCrystal() -- shared crystal sprite builder, opts.rim for
                                  the world's light along the body's upper or lower right edge
                                  (RimLight, a colour and a side), opts.seed
                                  for per-compound jitter (jitterFor), opts.hybrid for a fused
                                  hybrid look (drawHybridCrystal, its two bodies or three sheets
                                  set by fusedBodies), opts.dopant (DopantLook, a
                                  color+variant) for Anderson's doped look -- one small guest
                                  crystal seated in the host's base (addDopant, seated by
                                  dopantAnchor for an ordinary host and hybridDopantAnchor for a
                                  fused one, both honored on either branch so a fused host can
                                  also be doped; isPlateGuest picks the deeper seat, steeper tilt
                                  and PLATE_DOPANT_SCALE a monolayer guest needs to read as
                                  embedded rather than floating) -- and opts.plain to drop the
                                  reflection and the sparkles when the crystal is one piece of a
                                  larger composition; drawCrystalSilhouette() -- the habit's
                                  silhouette alone, filled flat with the same jitter, for a geometry
                                  mask (the Devouring Mirror's reflection); addBody() -- a body painted once on a
                                  texture known by all that went into it and shown as an image, the
                                  last KEPT idle ones kept; killTweensDeep(scene, obj) --
                                  the shared recursive tween-kill every caller about to destroy a
                                  Container runs first, and setTweensPausedDeep(scene, obj, paused) --
                                  its pause/resume counterpart, which OverworldScene.updateWorldSprites
                                  runs when a world sprite's visibility flips, since setVisible(false)
                                  hides a sprite without stopping the tweens animating it (scenes/panels/listDetail.ts's destroyPanel,
                                  franklin.ts's/kondo.ts's detail-pane re-render, BattleScene's
                                  opponent-crystal swap and turn-preview redraw), since Phaser's own
                                  destroy() leaves tweens targeting a dead object running and the
                                  sparkle/glow tweens handed out here repeat forever
    noether.ts                    makeNoetherAvatar() -- a landscape that every turn leaves unchanged, with charges going round its valley, and the valley from above about the head, world 1
    bloch.ts                    makeBlochAvatar() -- lattice body under an arch of envelope and travelling wave, world 2
    dresselhaus.ts               makeDresselhausAvatar() -- fullerene head on a rolled honeycomb tube, world 3
    landau.ts                  makeLandauAvatar() -- stack of cyclotron rings, one electron jumping between them, world 4
    majorana.ts                  makeMajoranaAvatar() -- figure cut into two mirrored halves over a Kitaev chain, world 5
    anderson.ts                   makeAndersonAvatar() -- scatter of splinters around a localized heart, world 6
    feynman.ts                   makeFeynmanAvatar() -- vertex/propagator diagram crossed by a bundle of paths, world 7
    kondo.ts                     makeKondoAvatar() -- one spin inside a round cloud of opposite spins, world 8
    franklin.ts                   makeFranklinAvatar() -- waves from two scatterers, light where their crests meet, and soft diffraction rings about the head, world 9
    sklodowskaCurie.ts            makeSklodowskaCurieAvatar() -- radium star over a decay curve, world 10
    guardians/                   What the ten avatar builders above share: light.ts (the brush: glowLine,
                                  curve, orb, ring, bloom, mind, runningLine) and figure.ts (paintedLayer,
                                  a figure's layer as a texture at the display's scale, on a small box
                                  of its own with `spot`, at half the size with `soft`; paintedNow for a
                                  figure that is read right away while others are painted ahead; pivot,
                                  turn, breathe, run, carry, floating for
                                  the slow motion. Every tween targets an object of the avatar, `run`'s
                                  counter included, so setTweensPausedDeep parks a figure out of sight)
    modelOfYou.ts                makeModelOfYou(scene, size, form, at, opts) -- The Model of You, World 10's
                                  second finale stage: consuming.ts's drawNetDisc network in the player's
                                  colour behind a geometry mask cut by crystals.ts's drawCrystalSilhouette
                                  (the mask source lives in world space, placed from `at`, reclaimed on
                                  DESTROY), over the darkened crystal, a dark cloud and a contact
                                  shadow, redrawn on
                                  SPARK_SLICE_MS; makeModelIcon() for the turn row. One file per finale
                                  form, the guardian-avatar rule applied to the boss's forms.
    quantumAdapted.ts            makeQuantumAdapted(scene, size, tint, playerColor, opts) -- The Quantum
                                  Adapted, the third stage: a dark cloud, a wide network dense at its
                                  heart and without an edge (cloudNetwork), then (last in the
                                  container, see STYLE.md's boss section) a gas and a spark
                                  emitter; retintQuantumAdapted() recolours it, or its reach, per round
                                  through the 'retint' data; makeQuantumIcon() for the turn row.
    quantumReach.ts              makeQuantumReach(scene, body, tint, playerColor, place) -- what the
                                  third stage does to the arena around it: World 10's stars at full
                                  light, a network on the floor in perspective, ties to the heart,
                                  lights running into it, dark corners. Corners and smoke go out with a
                                  view wider than the arena, and `beyond` is how far the floor's network
                                  goes on for it, drawn only then. Follows the body's alpha and
                                  visibility and is destroyed with it
    darkCloud.ts                 makeDarkCloud(scene, opts) -- the golems' dark field with no body in it,
                                  as smoke made of plain images turned over by one update listener
                                  (removed on DESTROY); the finale's second and third forms stand in it
    boss.ts                      makeBossCrystal() -- the golem of a world's pass, on the map, on the
                                  gate panel and in battle: puts the pictures of golem/atlas.ts together
                                  and moves them (the drift of each piece, the dark field, its strands,
                                  wisps, splinters and motes), plus the BOSS_SILHOUETTE_TOP/BOTTOM/
                                  HALF_WIDTH extents its callers lay out around and BOSS_FOOT, the default
                                  for its own `footDrop` option (where its feet and contact shadow land
                                  below the container origin); makeBossIcon() -- the same figure as one
                                  still image (battle/hud.ts's turn-order row); paintBossAhead() -- asks
                                  for a golem's pictures before it is put anywhere, and answers
                                  whether they are done
    golem/                       how a golem's pictures are made: body.ts (BODY, the pieces and their
                                  grains; LINKS, where the field runs between them; SPLINTERS), solids.ts
                                  (the habits of crystalHabits.ts as solids, and shapeOf(), the faces one shows
                                  when turned), looks.ts (SUBSTANCES and golemLook(), what each material
                                  adds: habit, tones, sheets), cut.ts (cutGolem() makes the grains,
                                  paintGrainOf() and paintEdgeLight() draw them with
                                  crystalPaint.ts), aura.ts (the dark field and its strands, and the light that
                                  holds a golem of the Ultraquantum edition in their place), atlas.ts
                                  (golemAtlas(), the texture and its cache, the last few kept;
                                  paintAhead() paints one a little in every frame). A body is told from
                                  its colour, so a rival's colour must be no other crystal's
    screeningAuras.ts           addScreeningAura()/removeScreeningAura() -- the persistent
                                  per-cloud aura a Kondo buff wraps around the carrying
                                  crystal in battle for the buff's whole duration
                                  (see "Stats and battle resolution" below for the lifecycle);
                                  one silhouette per KondoCloud, each drawing that cloud's
                                  physics, all in Kondo's own
                                  rust-orange (STYLE.md's "Battle status effects"); the same
                                  aura previews each cloud in Kondo's own panel
                                  (listDetail.ts's renderCloudDetailHeader)
    slotIcons.ts                makeSlotPips()/slotPipsWidth()/slotPipRadius()/
                                  slotMeterStates() -- Franklin's passive slots as small
                                  lavender diamonds (filled/open/locked), shared by
                                  franklin.ts's rows and slot row and the Lab's Abilities
                                  station (STYLE.md's "Slot icons")
    tokens.ts                   makeToken() -- qumatessence pickup sprite
    tutorialPictures.ts         makeTutorialPicture(scene, id, room) -- the picture of a page of the
                                  Tutorial station, one PicturePainter per TutorialTipId ("Tutorial
                                  pictures" below)
    storyPlates/                 The Story station's chapter pictures, paintings on a slab of rock
                                  wall: index.ts (makeStoryPlate(scene, plateId), STORY_PLATE_W/H),
                                  slab.ts (makeSlabPlate -- the rock, the wear, SLAB_LIGHT by world),
                                  brush.ts (pigments and hand-made strokes), world1.ts..world10.ts and
                                  arc.ts (one PlatePainter per chapter), scenery.ts (the pieces of
                                  land several plates share: lakes, flood, sea, pillars and arches,
                                  lava) -- see "Story plates" under
                                  "Lab stations and settings" below
    labRoom.ts                   The Lab's room: LabRoom (its structure and its light, two paintings
                                  through farLand.ts's addPainting, on the graphics card) and
                                  LAB_CLEAR_BOTTOM, where the magnet begins
    labMotifs.ts                 One small icon builder per Lab station (Qumatex/Road/
                                  Moves/Stats/Abilities/Tutorial/Settings/Title Screen -- see
                                  "Lab stations and settings" below), planted beside that station's
                                  own button in the room (HubScene.addStation), fixed-px art
                                  like every other builder in this directory, never run through
                                  ui/text.ts's fontPx()/fontScale()
    attackEffects.ts            The attack-effect engine, and the single entry point every caller
                                  imports from (it re-exports whatever the five modules below
                                  define publicly, so a caller never needs to know which one a
                                  given piece lives in). playAttackEffect() picks the shape --
                                  beam/eruption are ANALYTIC_SHAPES' per-move-id overrides
                                  (Landau's skyfallBeam/groundEruption), meteor/nova are
                                  ULTIMATE_SHAPES' overrides (Skłodowska-Curie's ultimateMeteor/
                                  ultimateNova, a 4-6s multi-phase sequence -- see "Stats and battle
                                  resolution" below), every other shape is per-MoveClass. Its own
                                  `level` param (Feynman's MoveLevel, §5, "Stats and battle
                                  resolution" below) escalates the effect into several staggered,
                                  growing repeats via playOrdinaryRepeats/playUltimateRepeats,
                                  only the last of which is wired to the real onImpact/onComplete.
                                  Its own `depthOffset` param (default 0, every BattleScene call site
                                  unaffected) shifts every object it creates (Graphics, images, emitters) by a fixed
                                  amount -- moveEffectPreview.ts (below) is the one caller that
                                  passes a nonzero value. playFlightEffect()/playTargetEffect() are the same
                                  engine's two preview entry points, picked between by
                                  travelsAcrossField(shape) (also exported): a move whose real cast
                                  crosses the field plays its whole windup->travel->impact beat
                                  through playFlightEffect, from and to wherever the caller puts the
                                  two ends, with the real cast's music duck left out. Everything
                                  else -- beam/eruption and meteor/nova, which summon themselves
                                  where they land, and buffring, cast by a crystal on itself --
                                  goes through playTargetEffect, centered on one point: those play
                                  their own full sequences (just without the windup), the shapes
                                  that keep their identity standing still (its PREVIEW_CENTERED set:
                                  ring/buffring, swell, vortex, flip) play centred on the point, and
                                  a travel-only shape reaching it is left with its enlarged impact
                                  shockwave. beam/eruption additionally play with their floor at
                                  the point itself (TARGET_ONLY_GROUND_DROP, forwarded to
                                  playBeam/playEruption's own `groundDrop`) rather than the
                                  GROUND_DROP below it a defender's body would sit on -- a preview
                                  stage has no body standing anywhere, so the caller hands in the
                                  floor line itself. Ordinary shapes dispatch
                                  through one SHAPE_PLAY registry (Record<shape, play fn>) shared
                                  by real casts and previews, so a new silhouette is one registry
                                  entry rather than a parallel if/else chain. resolveAttackShape()/attackEffectDurationMs()/
                                  attackEffectTotalDurationMs()/targetEffectTotalDurationMs() are
                                  exported for moveEffectPreview.ts's
                                  own use (below) -- the last two fold the `level` escalation's own
                                  stagger into the single-play duration, the real wall-clock time
                                  until a leveled cascade's last repeat settles
    attackAnchors.ts            EffectAnchor -- where one side of an effect draws, resolved live
                                  on every tween tick rather than copied once. followAnchor(get)
                                  tracks a game object through a thunk to whichever field holds it
                                  (BattleScene's playerAnchor/opponentAnchor; the thunk is what
                                  survives transmuteAdapted replacing opponentCrystal mid-effect),
                                  fixedAnchor(x, y) is a point that never moves (moveEffectPreview.ts's
                                  panel previews), latchAnchor(a) freezes one sample for a
                                  travelling shape's launch-time aim. See "Attack-effect anchoring"
                                  below for the attacker/target independence rule
    attackStyles.ts             EFFECT_STYLE (per-MoveClass color + silhouette), ANALYTIC_SHAPES/
                                  ULTIMATE_SHAPES (per-move-id overrides), resolveAttackShape()
    attackShapes.ts             The single-beat silhouettes and their timings: playWindup (attacker
                                  side), one play function per silhouette (playBolt, playLattice,
                                  playWave, playRing -- 2 fronts for plasmon's 'ring', 1 for the
                                  screening 'buffring' -- playFlip, playCombwave, playHop,
                                  playSever, playVortex, playRail, playHelix, playSwell, playMass,
                                  playBraid, playSplit, playBurst),
                                  playImpactShockwave (target side), WINDUP_MS/TRAVEL_MS/IMPACT_MS
                                  (beam/eruption's entries included, though their play functions
                                  live in attackAnalytics.ts), GROUND_DROP/GROUND_ASPECT, the shared
                                  drawing vocabulary (drawGlow/drawBloom/drawSpark/drawLitLine/drawAnnulus/
                                  drawArcRing, and shedEmbers for what flies), drawn as ink under light
                                  through attackFx.ts's inkUnder and lightAt,
                                  the exported `Direction` type, and arcPoint's `bow` multiplier (1 = standard up-bow,
                                  negative sags below the line for mass, split runs two heads at
                                  opposite signs)
    moveIcons.ts                makeMoveIcon()/moveIconColor() -- one small sign per MoveClass, painted
                                  once into a texture, for the battle menu and every list of moves
                                  (listDetail.ts's `signFor`)
    attackAnalytics.ts          Landau's Analytic pair: playBeam/playEruption (no attacker
                                  anchor; `groundDrop` overridable, since a preview stage's floor
                                  is the anchor itself) drawn with fxTextures.ts's painted
                                  material through attackFx.ts's fxImage/fxTileSprite/fxEmitter,
                                  plus the helpers the Ultimates share: layFlat/placeAt (an image
                                  on the ground plane / centred on a point), groundAngle (a
                                  particle heading along the floor), tumble (a glob's spin),
                                  belowGround (the death zone that removes debris the frame it
                                  falls back through the floor), QUANTITY_CAP (how far a
                                  leveled repeat's `scale` reaches particle counts and rates),
                                  hot (the move's color pushed toward white, the hottest points of
                                  every spectacle cast) and energyGlobs (the orb-texture debris
                                  emitter the eruption and the meteor's slam both throw:
                                  class-colored, born hot, shrinking through life -- the
                                  `shrinking` op -- spinning, under gravity, dying below the floor)
    paintedTexture.ts           addPaintedTexture(textures, key, w, h, paint, { onGpu, mips }) -- a texture
                                  painted on a 2D canvas and uploaded once, finished (addCanvasTexture
                                  for a canvas painted already); `onGpu`
                                  for a large one whose owner repaints it after a lost context
                                  (see "Panel frames" below), `mips` for one shown much smaller
                                  than painted, a crystal far down the road. oncePainted(scene,
                                  owner, paint, add) asks `paint` once in a frame until its large
                                  pictures are there, and then runs `add`. paintRows(textures,
                                  key, w, h, atOnce, begin) paints a texture worked out pixel by
                                  pixel, `atOnce` rows in each call, as the light of the
                                  ultraquantum attacks (`paintLight` of ultraquantum/attacks.ts)
    keptPictures.ts             keepPicture(group, ...keys) says that a scene takes a large picture that
                                  outlives it (guardian layers, whirls, plates of the map, the sheets of
                                  the last Lab), and dropOldPictures lets the longest unused go at each
                                  change of scene (ui/sceneChange.ts) until the rest fits KEEP_PIXELS.
                                  A new large texture that is painted once and kept has to call it.
                                  keepPlate(key) does it for the plate of a chapter
                                  (ultraquantum/plates.ts), which goes before the others
    fxTextures.ts               ensureFxTextures() paints the FX_TEX canvas textures the
                                  spectacle moves draw with (glow, spark, ring, smoke, orb -- a
                                  ball of energy, ORB_PX = 192 so a leveled meteor keeps its skin
                                  -- shell -- a hollow sphere, the nova's shockwave's limb --
                                  plasma -- a disc of bright filaments, the sphere's skin --
                                  column, streak, flare, rays, flow, and for wreck.ts the five
                                  patterns of cracks, the crater, and the billow and the rock,
                                  which have several frames side by side, painted by
                                  paintGroundAhead once the title is open) once per Game, with 2D-canvas
                                  gradients and seeded value noise; called at boot from
                                  TitleScene.create and guarded again by every play function.
                                  ringDisplaySize()/shellDisplaySize()/orbDisplaySize() convert a
                                  wanted radius to the image size that puts the texture's
                                  crest/limb/skin there
    strip.ts                    A strip of triangles with its own pipeline: the sheets of cracks that
                                  heal (`wreck.ts`) and the light of the ultraquantum attacks
    wreck.ts                    What an Ultimate does to the ground: `Wreck` (hold/strike/draw/
                                  heal/linger), made hidden while the attack gathers, `BREAKS` (one entry
                                  to each way of breaking), `Wrecks` for the cascades of the
                                  ultraquantum attacks, and `kick`, the camera's. attackUltimates.ts's
                                  `wreckUnder` makes one for a normal form, and a Form names its own
                                  as `breaks`
    attackUltimates.ts          Skłodowska-Curie's Ultimate tier: playMeteor/playNova and their
                                  summon->charge->impact->aftermath phase functions,
                                  METEOR_TOTAL_MS/NOVA_TOTAL_MS, plus the whiff path's
                                  startMeteorFizzle/startNovaFizzle (one dissipation spanning the
                                  impact+aftermath pair, its objects built by Impact and handed to
                                  Aftermath through a `Shared` record), drawRune (a glowing arc
                                  ring), strainAt (the charge's held strain,
                                  which goes slack on a whiff), the UltimateStage each Ultimate
                                  takes (a far point and a floor rect -- DEFAULT_ULTIMATE_STAGE for
                                  a bare field, BattleScene.ultimateStage for the arena,
                                  moveEffectPreview.ts's pane corner and bottom for a stage),
                                  meteorSize/meteorProgress (the approach's perspective law,
                                  METEOR_FAR_DEPTH deep to start, a whiff stalling at
                                  METEOR_BREAK_T), rollArcs/drawSkinArcs (the lightning off the
                                  ball, re-rolled every ARC_MS), the MeteorContact record Charge
                                  leaves in `Shared` for the slam or the break-up, the records
                                  that span phases on a clock of their own -- MeteorSlam
                                  (startMeteorSlam/drawMeteorSlam/endMeteorSlam, the explosion
                                  born at contact and burning through the Aftermath,
                                  METEOR_BLAST_MS), NovaCore (the core, halo and disc Charge
                                  builds and Aftermath tears down) and NovaBlast
                                  (startNovaBlast/drawNovaBlast/endNovaBlast, the sphere born at
                                  the strike, NOVA_BLAST_MS) --
                                  METEOR_BLAST_R/NOVA_SHOCK_R (how far each blast front travels
                                  before it has faded), and the dustOf/paleOf shades that, with
                                  attackAnalytics.ts's hot, keep a meteor's or nova's light,
                                  energy and dust all in the move's tuned color (only the whiff
                                  stays FIZZLE_GREY)
    moveEffectPreview.ts         startMoveEffectPreview(params, key?)/stopMoveEffectPreview(key?) --
                                  loops a move's real battle effect (above) inside a guardian panel's
                                  detail pane (Noether's Moves section, Feynman's leveling pane,
                                  Kondo's self-buff step, Landau's/
                                  Skłodowska-Curie's own two-column panels, scenes/panels/noether.ts,
                                  feynman.ts, kondo.ts, landau.ts, sklodowskaCurie.ts's own
                                  renderMoveDetailHeader/renderSelfBuffMoveDetailHeader calls,
                                  scenes/panels/listDetail.ts) rather than a static icon. A move that
                                  crosses the field demonstrates that whole flight, its caster and
                                  target laid out across `params.clip` by this module's own FLIGHT_*
                                  fractions (the battle's low-left-to-high-right diagonal, flattened
                                  to a stage's proportions); one that arrives on a single point plays
                                  on `params.at`, the caller's own pane centre or the crystal a
                                  self-buff is cast on -- except the ground-anchored shapes
                                  (beam/eruption/meteor, the GROUND_LINE_Y map), which play on the
                                  stage's own floor line (a fraction of the stage height per
                                  shape, the meteor's lower to leave room for its ball above it)
                                  so the beam lands on the ground instead of ending in mid-air,
                                  the eruption's floor rings stay inside the stage and the
                                  meteor's ball condenses inside it. Plays at a
                                  PREVIEW_DEPTH_OFFSET pushing the effect's objects (normally
                                  depth 58-61) above a dialogue panel's own container (depth 100) so
                                  it draws on top of the pane instead of underneath it -- that same
                                  nonzero offset is what marks the objects as a detached preview for
                                  attackFx.ts, and doubles as that chain's identity there, which is
                                  what lets two chains on screen at once be clipped to different
                                  rectangles (each chain takes its own band off
                                  PREVIEW_DEPTH_OFFSET, PREVIEW_DEPTH_STRIDE apart, fixed for as
                                  long as its key has a chain). `params.clip` is the rectangle that
                                  chain plays inside, re-declared on every start/retarget so the clip
                                  follows its stage; the caller (listDetail.ts's drawPreviewStage)
                                  hands in the same rect it drew the stage frame from. `params.level`
                                  (Feynman's MoveLevel) is forwarded straight into the play's own
                                  `level`, so a leveled move's preview escalates the same way a
                                  real cast does. `params.subject` is the pane's own caption for
                                  the move (`displayName`, passed by both of listDetail.ts's
                                  openers): it is what tells two moves of one class apart (Kondo's
                                  five self-buffs all play the one screening ring), so picking
                                  the other one still reads as a change. Tracks any number of
                                  independent, simultaneously-looping preview *chains* in a
                                  `Map<string, PreviewChain>` keyed by `key` (default
                                  `'default'`, which every caller uses since every pane shows one
                                  move at a time; a caller that ever keeps two stages live at once
                                  keys each separately). Calling startMoveEffectPreview again on
                                  the same key is how a pane follows the player's selection:
                                  `sameDemonstration` compares the new params with the chain's
                                  own `current` (subject, class, shape override, level, and the
                                  `at`/`clip` stage geometry), and a match -- a rebuild for a
                                  purchase, a page turn of the list beside the pane, a picker row
                                  highlighted with nothing committed -- leaves the play in flight
                                  alone and only re-declares the clip; anything else is a
                                  **restart**: the chain's own in-flight objects are wiped that
                                  instant (attackFx.ts's `cancelPreviewFx(depthOffset)`, that one
                                  chain's batch), its pending loop timer dropped, its generation
                                  bumped, and the new move played from its first frame. Switching
                                  move, quasiparticle or carried level therefore cuts straight to
                                  the new demonstration rather than finishing the old cycle
                                  first, and two plays never overlap on one chain (a sound the cut
                                  play had already launched plays out, audio/sfx.ts being
                                  fire-and-forget). Callers must NOT call stopMoveEffectPreview()
                                  unconditionally right before a startMoveEffectPreview() on the
                                  same key in the same rebuild (that would restart the loop on
                                  every click, changed or not) -- only from a branch that starts
                                  no preview of its own (Noether's Stats section, whose pane has
                                  no animation in it, his Moves section's own empty-forSale
                                  state, which renders no pane at all, and Feynman's level-up
                                  question streak, which replaces the whole panel with questions)
                                  or a real teardown (OverworldScene.closeDialogue()/
                                  HubScene.closeDialogue(), which call the no-key form to stop
                                  every chain at once). Stopping also wipes whatever is mid-flight
                                  (attackFx.ts's cancelPreviewFx), so closing a panel takes its
                                  animation with it rather than leaving a multi-second Ultimate
                                  sequence playing over the room
    attackFx.ts                  fxGraphics()/fxImage()/fxTileSprite()/fxEmitter()/fxRetire()/
                                  FxSpout/fxCounter()/fxDelayedCall()/cancelPreviewFx()/
                                  setPreviewClip()/clearPreviewClip() -- the
                                  object-creation choke point every attackShapes.ts/attackAnalytics.ts/
                                  attackUltimates.ts effect draws through, so a *preview* of an effect can be torn down
                                  mid-flight, and where every effect object gets the arena tag
                                  (markArena()/isArena(): what BattleScene's pulled-back camera
                                  renders as the world rather than the HUD, also set by BattleScene
                                  itself on its backdrop, crystals and shadows). A nonzero depthOffset means "detached preview" (it is 0
                                  for every BattleScene call site and large for moveEffectPreview.ts's
                                  panel previews) and is the sole condition for tracking anything here
                                  -- a real cast allocates and tracks nothing extra and stays
                                  fire-and-forget, every phase destroying its own objects in its own
                                  onComplete (an emitter through fxRetire, which stops it and destroys it
                                  once its last particle can have died). What a preview creates is
                                  tracked as a batch per depthOffset -- each chain's own identity,
                                  since moveEffectPreview.ts hands every chain a distinct one --
                                  so `cancelPreviewFx(depthOffset)` wipes one chain (the restart
                                  path, which keeps that chain's clip for the play that follows),
                                  `prunePreviewFx(depthOffset)` drops what has finished from its
                                  batch as each loop starts, so a panel left open tracks only what
                                  is in flight,
                                  and the no-argument form wipes every chain and every clip (the
                                  teardown path). Either stops tracked tweens
                                  before destroying tracked objects: a Phaser tween's stop() fires
                                  onStop, never onComplete, so no phase chained off an onComplete gets
                                  to draw anything new after the cancel. setPreviewClip registers the
                                  rectangle a preview is confined to, keyed by that same depthOffset,
                                  and fxGraphics masks every preview Graphics to it as it is created
                                  (a real cast passes 0, finds no entry and is masked by nothing) --
                                  a re-declaration for the same scene redraws the existing mask's
                                  source rather than swapping in a new mask object, since Graphics
                                  already in flight hold a reference to it
    colors.ts                   shade(), darken(), blend(), hueShift(), hashSeed()/seededRandom() --
                                  the deterministic per-compound PRNG jitterFor() (crystals.ts) is built from
    finland.ts                   FINLAND_COAST, FINLAND_ISLANDS, FINLAND_LAKES -- the real
                                  outlines from Natural Earth 1:10m in the map's native px, flat
                                  x, y lists. Data only, generated once
    qumatuomiPaint.ts            The country as a painting: WORLD_POSITIONS, worldsAt(x, y) (which
                                  worlds share the ground at a point, and how much), LAND[w] (the
                                  colour of world w's ground at a point) and paintCountry(ctx,
                                  scale, discovered, look?), which mixes them, lays mist over the rest
                                  and cuts coast and lakes. The ground of all ten worlds is worked
                                  out once and kept (`groundImage`)
    qumatuomiMap.ts              buildQumatuomiMap(scene, { width, height, discoveredWorlds,
                                  unmarked }) -- the painted country as a texture (kept per size and
                                  set of worlds) with landmarks, the dotted road and one circle marker
                                  per world (STYLE.md's "Qumatuomi map"), scaled uniformly to fit
                                  the given width/height. Returns
                                  { container, markers, width, height } -- markers is a { world,
                                  marker: Phaser.GameObjects.Shape }[] (each also carries
                                  setData('world', n)) so a caller can attach its own click
                                  handling/tooltips later; width/height are the actual rendered size
                                  (uniform scale-to-fit is usually smaller than the requested budget
                                  on one axis). Knows nothing about scene.game.registry, travel
                                  costs, or any panel -- scenes/panels/bloch.ts and overlook.ts
                                  each wire their own setInteractive/pointerdown handling onto
                                  the returned markers, and TitleScene shows it as a backdrop, on
                                  the slab drawQumatuomiPlate(scene, scale) paints under and over it.
                                  paintQumatuomiSlab(ctx, scale, res, look, ink) paints the land as
                                  a cut plate with its side and its glow: for the title and
                                  for the map on the ground at the end of World 10.
    groundPicture.ts             GroundPicture: an Image laid on the ground, given as strips from the
                                  far edge to the near one, each with its y, left, right and alpha.
                                  On WebGL it goes into the same batch as other images, 8 columns to a
                                  strip, since one quad would bend the picture.
  audio/
    blasts.ts                   BLASTS: the landings of the great attacks as stacks of layers, laid
                                  into any audio context by layBlast
    cueBank.ts                  Renders the large cues ahead in an OfflineAudioContext, off the main
                                  thread, and starts one buffer in the frame of the hit:
                                  prepareLanding/playLanding for every attack (a shape without a blast
                                  has playImpactSfx, and so has one that is not ready), and
                                  prepareQuantum/playQuantumLaunch with the layer of the
                                  ultraquantum forms
    sfx.ts                      Procedural sound effects: attack/impact/fizzle, playGuardianChime, and
                                  the short cues of the interface -- playPressSfx (every plate, from
                                  ui/plates.ts), playAnswerSfx (with the answer's fire in battle, and
                                  at a battle's or Feynman's question), playPickupSfx, playEncounterSfx
                                  (from ui/sceneChange.ts, under the facets), playVictorySfx and
                                  playDefeatSfx (endBattle). All of them go through
                                  music.getSfxBus().dest, the bus the effects volume acts on;
                                  `master` beside it is where everything heard comes together
    modernScores.ts             The "Modern" soundtrack: twenty scores written in arranger.ts's
                                  notation, one function a score, arranged on first use by
                                  modernScore(key). THEME (World 1's tune, broken in World 8,
                                  learned in World 10) and CHORUS (the first battle's refrain,
                                  back in the last one) are the two tunes that recur.
    arranger.ts                 The notation: melody() reads "E5q. G5e | A5h rh" and checks the
                                  bar lines; bass()/arp()/harmony()/pedal() are figures that
                                  follow the chords of a section, drums are grids of x and `.`;
                                  arrange() makes the tracks. A wrong bar, chord or note is a
                                  "music:" error on the console. zonesOf() lists the samples a
                                  score needs.
    instruments.ts              INSTRUMENTS: every sample the Modern scores play, synthesized
                                  in plain arithmetic (no Web Audio, so it runs in a worker).
                                  An instrument is sampled every few semitones (zoneOf).
    mixer.ts                    Mixer: plays a Modern score in plain arithmetic into three stereo
                                  stems (dry, to the hall, to the echo), chunk after chunk and round
                                  its loop. Envelopes, vibrato, lowpass, drive and panning of every
                                  voice are computed here as the Web Audio nodes would. Pure, like
                                  instruments.ts. A new setting of a VoiceConfig is played here.
    instrumentWorker.ts,        The workers of the Modern music, one script: up to three make the
    sampleBank.ts                 samples (crewSize(), one on a small processor, since they share it
                                  with the picture) and one more holds them and mixes. load(zones)
                                  is for a piece that is waiting, load(zones, true) for one that
                                  may come next, which a single worker makes after all that is
                                  urgent. When one of them stops
                                  (no memory, or a browser that refuses workers) every sample and
                                  stream is lost, fail() hires new ones, and the second time the
                                  main thread does the work, one zone or chunk to a task; onLost
                                  tells the engine, whose beginAgain() asks for the track again.
                                  sampleBank.open() gives a StemStream: ask() for a chunk (made into
                                  AudioBuffers as it arrives, not in the frame a battle begins in),
                                  pour() them where they go. It is `ready`, and settled() resolves,
                                  once all that was asked for is there. The worker is inlined into
                                  the bundle
                                  (`?worker&inline`), so the single-file build has it too.
    music.ts                    MusicEngine and the "Classic" soundtrack (SCORES). Both
                                  styles are keyed `overworld:${world}`/`battle:${world}`, and
                                  setStyle(MusicStyle) picks one + restarts the current track,
                                  takeHall() gives a Modern piece one of the convolvers that are
                                  kept for it (a convolver stops the main thread while it is
                                  handed its impulse, 30 to 80 ms on a fast computer, so none is
                                  built in the frame a piece begins in),
                                  makeBattleScore() generates worlds 2-10's battle themes
                                  (classic world 1 is hand-written), duck() for attack beats.
                                  play() hands music to the audio graph a little ahead of the audio
                                  clock, topped up every SCHEDULE_TICK_MS. Classic notes go
                                  SCHEDULE_AHEAD_S ahead, never a whole loop at once: a scheduled
                                  note is live nodes on the audio thread until it has sounded, and
                                  a battle loop in one go is about two thousand of them. The Modern
                                  stems go MODERN_AHEAD_S ahead in buffers of CHUNK_S, each begun on
                                  the frame the one before it ended on, so the audio thread carries
                                  a few sources, the hall and the echo whatever the score. Do not
                                  play Modern notes as live nodes: a battle then holds over a hundred
                                  sources, a fifth of a laptop's core and more than a phone's audio
                                  thread has, and an envelope whose first event falls a hair after
                                  the frame its source begins in lets one sample through at full
                                  gain, which is a click. scheduleTrack takes the
                                  window of start times to schedule, and a note's time is the
                                  same running sum whichever window it falls in.
                                  renderScore(which, style, seconds, rate) renders a score offline
                                  into an AudioBuffer through the same master bus, ambience
                                  bus, stems and schedulers play() uses (the OfflineAudioContext is
                                  suspended every two seconds to be handed the next slice,
                                  since play()'s lookahead timer cannot drive one), for
                                  captures outside the game loop (the promotional video,
                                  PROMO_VIDEO_BUILD_TASK.md);
                                  the live engine's context and timers are not involved.
                                  openClassic()/openModern() build a Session (the graph of one
                                  track and its end()) with a Feed that hands over what sounds
                                  up to a time, and begin() crossfades to it and keeps it fed. A Classic score is
                                  replaced in 0.15 s; a Modern one recedes under the next
                                  (MODERN_TO_BATTLE, MODERN_TO_WORLD), each track having a gain
                                  that brings it in, one that takes it out and the one duck()
                                  dips. leaves() notes where a world's Modern score goes on after a
                                  battle, the section it was nearest to. A Modern score whose
                                  samples and first MODERN_AHEAD_S are not there lets the track
                                  before it play on until they are; prepare() then has the samples
                                  of the world's battle and of the Lab made ahead and the first
                                  MODERN_AHEAD_S of each mixed (`openings`), so that they begin in
                                  the frame they are
                                  asked for, and lets go of the rest. scoresAfter() names what may
                                  come after a score of the last Lab, and a battle out of that Lab
                                  leads back to it. A Modern score that is asked for while it still
                                  sounds, since what was asked for after it was never ready, goes on
                                  as it is, unless its stream is lost. setStyle() closes the openings
                                  and lets go of the whole orchestra (sampleBank.release()), so no
                                  sample and no worker is kept while the music is off or Classic.
                                  The ten overworld scores are one darkening arc keyed to
                                  WORLDS.md's light rule (DESIGN.md §7's "Soundtrack" is the
                                  world-by-world table): C tonic through worlds 1-6 with the
                                  mode draining, a tritone to F# at world 7 that never comes
                                  back. Classic worlds 1, 7 and 8 are hand-written Score
                                  literals because their shape isn't a chord progression plus a
                                  melody contour (7 is a whole-tone canon with no harmony at
                                  all; 8 transforms world 1's own melody); every other classic
                                  overworld comes from makeOverworldScore(), whose optional
                                  knobs (bassMode/padMode/leadOctave/leadWet/mirrorDelayBeats/
                                  extraTracks...) all default to the plain arrangement.
                                  Battle articulation (turnoverWalk/keepOpening/
                                  battleSnarePattern/battleHatPattern/crashTrack) is applied
                                  in makeBattleScore AND again in world 1's hand-written
                                  BATTLE_SCORE -- a change to the battle feel has to be made in
                                  both or world 1 silently diverges from the other nine.
  data/
    types.ts                    Move, Material, MoveClass, MaterialType, CrystalVariant, Stats
    balance.ts                   Every pure battle/economy formula, deliberately free of any
                                  Phaser import (unlike materials.ts, which pulls in Phaser via
                                  art/colors.ts at module scope) so game/scripts/balance-sim.mjs
                                  can transpile and import it directly at runtime: BASE_STAT,
                                  DEFAULT_STATS, STAT_LABELS (the player-facing name of each
                                  Stats field -- see "Stats and battle resolution" below),
                                  enemyStatsForWorld(), statUpgradeCost(),
                                  shopCost(), ANALYTIC_MOVE_COST/KONDO_CLOUD_COST (Landau's
                                  and Kondo's flat move prices, §5),
                                  MOVE_LEVEL_MULTIPLIERS, MOVE_LEVEL_STREAKS,
                                  feynmanLevelCost(), battleStakeForWorld(),
                                  FRACTIONAL_GUARD_DAMAGE_MULT/ANYON_ECHO_FRACTION/
                                  ANYON_ECHO_CRIT_MULTIPLIER/
                                  EDGE_CURRENT_MISMATCH_MULT/LAST_SCATTERING_MIN_HP/
                                  FULL_REFLECTION_CHANCE (Franklin's passives, §5),
                                  HYBRID_AURA_ATTACK_MULT/HYBRID_AURA_DAMAGE_MULT (every
                                  hybrid's built-in Hybrid Aura, §4),
                                  MISMATCH_MULTIPLIER, SCREEN_REDUCTION_BY_LEVEL (Kondo's buff-cap
                                  math, §4/§5), restoringHealFraction()/anomalousPull()/
                                  pullToward() (Restoring Cloud's heal, Anomalous Cloud's pull on
                                  chance rolls), energyFactor()/lifetimeFactor() (the two mirror
                                  stat levers off the shared statLever curve),
                                  BASE_CRIT_CHANCE/CRIT_DAMAGE_MULTIPLIER, and
                                  resolveHitDamage() -- the exact
                                  stat-lever/crit/mismatch/final-product math
                                  BattleScene.resolveHit calls into rather than computing inline,
                                  so the battle scene and the balance simulator can never
                                  disagree on what a hit deals. materials.ts imports the
                                  stat/economy exports from here and re-exports them, so every
                                  existing `import { shopCost, ... } from '../data/materials'`
                                  call site is unaffected.
    materials.ts                 MOVES, TYPE_LOOK, materialTypeLabel() -- MaterialType's
                                  player-facing name (e.g. 'metallicMagnet' -> "Metallic
                                  Magnet"), read by Qumatex's type filter and by
                                  gen-docs.mjs so a raw camelCase identifier is never shown
                                  to a player, WORLD_CRYSTALS, WORLD_RIVALS,
                                  PLAYER_MATERIAL, ORDINARY_MOVE_IDS (every plain
                                  quasiparticle strike, i.e. no quiz gate/tunable class/
                                  self-buff/golem machinery -- what Noether's panel browses)
                                  and SHOP_MOVE_IDS (those minus the free starting Phonon
                                  Beam, i.e. what she actually sells), ANALYTIC_MOVE_IDS,
                                  ULTIMATE_MOVE_IDS, GOLEM_MOVE_IDS, PLAYER_MOVE_IDS
                                  (every move a player can hold, i.e. the roster minus the
                                  opponent-only GOLEM_MOVE_IDS -- what Superposition Mode's
                                  blanket grant hands out), ULTIMATE_CLASS_UNLOCK_COST,
                                  TUNABLE_MOVE_CLASSES, RIVAL_9_TYPES, WORLD_NAMES/worldName()
                                  -- the latter the "name, falling back to World N" read every
                                  caller showing a world by name uses (the Lab's door station,
                                  Bloch's destination rows, a world's own entry banner),
                                  getWildPool(), getRival(world, rival9Type?),
                                  compatibleMoves(),
                                  canHost(), getPlayerMaterial(), getPlayerStats(), getBattleMoves(),
                                  hostableMoveIds() -- form + Anderson dopant's move ids,
                                  findMaterialByName(), findFormByName() -- the same lookup with
                                  the starting PLAYER_MATERIAL added,
                                  rollRival9Type() -- rolls World 9's rival's random MaterialType,
                                  fed into getRival() (see "Rival/boss fights" below),
                                  getTunedMoveClass()/tunedMoveDisplayName() -- read a tunable move's
                                  tuned quasiparticle (falling back to its default 'phonon' class),
                                  shared by Landau's Analytic moves and Skłodowska-Curie's Ultimate
                                  moves alike since both read/write the same registry/save
                                  moveClassTuning map,
                                  MOVE_LEVEL_NAMES/MOVE_LEVEL_MULTIPLIERS/MOVE_LEVEL_STREAKS/
                                  getUnlockedMoveLevel()/getMoveLevel()/effectiveMovePower()/
                                  feynmanLevelCost()/
                                  moveDisplayName() -- Feynman's move-leveling (§5, World 7): the
                                  highest tier a move has landed (registry/save moveLevels) and
                                  the tier it is currently carried at (registry/save
                                  carriedMoveLevels, the level everything outside his own panel
                                  means), its power scaled by that carried
                                  level's multiplier, the qumatessence cost to attempt the next
                                  tier, and the composed display name (level prefix plus
                                  tunedMoveDisplayName, or a 'screening' move's own static name)
                                  every rendering site reads,
                                  allCrystals() -- every WORLD_CRYSTALS entry deduped by name, feeds
                                  Dresselhaus/Majorana/Anderson's Superposition Mode candidate pools,
                                  hybridRecipeResult()/HYBRID_RECIPES -- Majorana's named parent-pair
                                  recipe catalog, combinableHybridResults() -- every recipe reachable
                                  from a pool, indexed by result, combineMaterials() -- Majorana's
                                  hybrid-material fuser
    passives.ts                   PASSIVES/FRANKLIN_PASSIVE_IDS/PASSIVE_OWNERS/
                                  PASSIVE_OWNER_LABELS -- Franklin's whole-battle passive
                                  abilities (id/name/owner/description/cost);
                                  PASSIVE_MAX_SLOTS/PASSIVE_SLOT_COSTS (the slot ladder:
                                  three slots, bought one at a time at 200/800/3200) and
                                  Passive.slots (how many a passive takes while active);
                                  activePassiveIds()/allActivePassiveIds()/passiveSlotCount()/
                                  passiveSlotsUsed() -- the registry readers every scene and
                                  panel goes through; BUILT_IN_PASSIVES (id/name/description
                                  only -- no owner, cost or slot: the passives a crystal has
                                  by what it is, today every hybrid's Hybrid Aura),
                                  builtInPassiveIds(material) (the ids a material carries,
                                  judged by isHybridMaterial on its name -- never persisted,
                                  read fresh off the form by BattleScene.create and the Lab)
                                  and passiveName(id) (name lookup across both catalogs,
                                  undefined for a stale id)
    tokens.ts                    Qumatessence value tiers + weights, the values of Epoch 1. A map keeps
                                  these, and OverworldScene's stakeFactor() multiplies them by the
                                  epoch, for the label and for what is collected
    quiz.ts                      Per-world physics question pools (WORLD_QUESTIONS[1-9]) as the
                                  primary wild-encounter quiz source; a few materials additionally
                                  carry a supplementary pool in MATERIAL_QUESTIONS (multi-world
                                  materials with topic-uniform content, plus every WORLD_CRYSTALS[10]
                                  hybrid result), which getWorldQuestion(world, materialName)
                                  coin-flips against the world's own pool whenever the fought
                                  material has one and is authored into that world's own
                                  WORLD_CRYSTALS entry (materials.ts's isNativeToWorld) -- so a
                                  compound reaching World 9 only through its inheritance loop is
                                  asked World 9's own questions, not the session it was written
                                  for. World 10 draws differently: getWorldQuestion(10,
                                  materialName) coin-flips between the fought hybrid's own
                                  MATERIAL_QUESTIONS pool and ML_LECTURE_QUESTIONS (session10.tex,
                                  the course's ML finale) -- plus the world-tagged ANALYTIC_QUESTIONS pool
                                  (AnalyticQuestion carries worlds: number[]) via
                                  getQuestion(pool, visitedWorlds?) for Landau's two quiz-gated
                                  Analytic moves -- draws only questions tagged with a visited
                                  world's topic (falling back to the full pool if that intersection
                                  is ever empty), every draw of either kind going through deal(),
                                  which asks a whole pool before one of it comes again -- and for
                                  Feynman's move-leveling streak (§5, World 7), the same pool drawn
                                  without repeats until it is used up -- and the broad,
                                  any-topic ULTIMATE_QUESTIONS pool via the same function for
                                  Skłodowska-Curie's two Ultimate moves -- no visited-world
                                  filtering, since the finale is meant to test everything the course
                                  covered, not one world's own topic
    greetings.ts                 Per-MaterialType flavor lines (encounter/victory/defeat),
                                  golemVictoryLine for a golem at a pass or behind a portal, and
                                  DEFEAT_LESSON, the line under a lost fight's physics
    moveLore.ts                  MOVE_CLASS_LORE -- one short paragraph per MoveClass on what
                                  that quasiparticle is in physics, shown under the animation
                                  in the Lab's Moves station. Keyed by class rather than by
                                  move id, so a tunable move reads the entry for whichever
                                  class it currently carries. MOVE_CLASS_LORE_BRIEF is the
                                  Brief version, read through moveClassLoreFor() at the Text
                                  Length setting
    statLore.ts                  STAT_LORE -- one short paragraph per Stats field on what that
                                  stat is in physics and why it does what it does in a fight,
                                  shown in the detail pane of Noether's Stats section. Energy/
                                  Momentum/Lifetime are the three numbers that define a
                                  quasiparticle, so this is the crystal's own excitation
                                  spectrum rather than invented RPG attributes. STAT_LORE_BRIEF
                                  is the Brief version, read through statLoreFor() at the Text
                                  Length setting
    guardianQuotes.ts            GUARDIAN_QUOTES -- every guardian's opening line (a Story Mode
                                  line, plus a Superposition Mode line for the four whose service
                                  is gated on progress), the quote beside the portrait every
                                  panel under scenes/panels/ opens with (guardianHeader.ts);
                                  GUARDIAN_QUOTES_BRIEF the Brief version of every line, read
                                  through guardianQuoteFor() at the Text Length setting
    materialdex.ts               Per-material physics blurb for Qumatex, per-type for a rolled golem --
                                  MATERIAL_BLURBS/materialBlurb(), the full blurb the Qumatex
                                  station shows; MATERIAL_BLURBS_BRIEF/TYPE_FALLBACK_BLURBS_BRIEF
                                  the Brief versions of every blurb of BRIEF_MIN_WORDS words or
                                  more, read through materialBlurbFor() by the end-of-battle
                                  summary at the Text Length setting; HYBRID_FUSION_LORE, a
                                  separate epic-plus-physics blurb per HYBRID_RECIPES result for
                                  Majorana's panel
    save.ts                      localStorage schema + persistFromRegistry()/load()
    tutorial.ts                    TUTORIAL_TIPS (copy + per-topic `unlock`)/visibleTutorialPages() --
                                    contextual + replayable tutorial copy. TUTORIAL_TIP_BRIEF is the
                                    Brief body of every popup topic, read through tipBodyFor(); the
                                    Tutorial station always shows the full body. TUTORIAL_TIP_FINGER
                                    holds both bodies of a topic that names a key, for a phone or a
                                    tablet with the walking arrows up, and `beside`, what a computer
                                    with the arrows up adds to its own; content-lint asks for it
    edition.ts                     the two versions of the game: edition() (null in the original one),
                                 switchEdition/editionFromAddress, which fetch
                                 src/ultraquantum/, PUBLISHED, saveSuffix() for the slots of trials,
                                 UltraquantumProgress. See "The Ultraquantum edition"
    settings.ts                    DENSITY_PRESETS/DEFAULT_ENCOUNTER_DENSITY/leastWilds() -- wild-encounter density presets,
                                    FONT_SCALE_PRESETS/defaultFontScale() -- text-size presets whose
                                    default is per device, Large on a handheld (isHandheldDevice(),
                                    a coarse pointer that cannot hover) and Normal elsewhere --
                                    MUSIC_STYLE_PRESETS/DEFAULT_MUSIC_STYLE,
                                    DIFFICULTY_TIER_PRESETS/DEFAULT_DIFFICULTY_TIER -- B.Sc./M.Sc./
                                    Ph.D. difficulty tier, data/balance.ts's DIFFICULTY_MULTIPLIERS
                                    applied to enemyStatsForWorld -- WORLD_SIZE_PRESETS,
                                    TOUCH_CONTROLS_PRESETS/touchControlsActive()/fingerWalks(), ON_OFF_PRESETS with
                                    tutorialTipsEnabled()/storyScreensEnabled() (the registry readers every
                                    scene asks "does this screen play", and defaultStoryScreens(superposition),
                                    the one setting whose default differs per save slot),
                                    STORY_LENGTH_PRESETS/DEFAULT_STORY_LENGTH/storyLength() (the "Text Length"
                                    row: Brief or Detailed story screens, tip popups, guardian-panel
                                    prose, end-of-battle blurbs and Moves-station paragraphs, Brief by
                                    default), BRIEF_MIN_WORDS (the length a governed text gets a Brief
                                    sibling from, and the ceiling on single-version effect descriptions;
                                    read by content-lint's check 19), and
                                    SETTINGS_CATEGORIES/DEFAULT_SETTINGS_CATEGORY, the Settings panel's own
                                    Gameplay/Story/Presentation/Sound grouping, and MUSIC_VOLUME_PRESETS/
                                    SFX_VOLUME_PRESETS/DEFAULT_VOLUME, the gains of its two volume rows
    story.ts                       PREMISE -- the Story station's first chapter --
                                    STORY_BEATS -- per-world Decoherence-arc line shown once per save on
                                    advancing worlds (hasSeenStoryBeat/markStoryBeatSeen over storyBeatsSeen) --
                                    WORLD_GOAL_TEXT -- per-world one-liner for the goal-tile banner,
                                    falling back to a generic line for a world with no entry;
                                    WORLD_GOAL_TEXT_FALLEN holds the line that takes its place once
                                    that world's rival has fallen (World 10 only), picked by
                                    worldGoalTextFor() -- and
                                    FINALE_TITLE/FINALE_BODY, the arc's closing screen, read at the
                                    map at the end of World 10 each time the player studies it
                                    (OverworldScene.showFinalePanel), FINALE_STAGES -- the two screens
                                    between World 10's three finale stages (title, body, button, keyed
                                    by the stage about to begin; BattleScene.renderStagePanel) -- and
                                    FINALE_VICTORY_LINE, the end-of-battle line once the third stage
                                    falls, and FINALE_DEFEAT_LINE, the one for a fall to the second or
                                    third. STORY_BEATS_BRIEF/FINALE_BODY_BRIEF/FINALE_STAGES_BRIEF/
                                    FINALE_VICTORY_LINE_BRIEF/FINALE_DEFEAT_LINE_BRIEF are the Brief
                                    versions, read through storyBeatFor()/finaleBodyFor()/
                                    finaleStageFor()/finaleVictoryLineFor()/finaleDefeatLineFor().
                                    AFTER_STORY/AFTER_STORY_BRIEF (afterStoryFor()) are the two texts
                                    read there in place of the ending at a cleared later epoch
    epochs.ts                      The state side of the post-game epochs (balance.ts holds their
                                    numbers): getEpoch/getEpochUnlocked, epochProgressOf, allRivalsFallen,
                                    wasEpochCleared/keepClearedEpoch, everVisitedWorlds, switchEpoch,
                                    canBeginNextEpoch/beginNextEpoch.
                                    rivalDefeated/visitedWorlds stay the current epoch's; the rest wait in
                                    epochProgress -- see "Epochs" under "Rival/boss fights"
    storyLog.ts                    storyLog()/storyLogIndex() -- the whole Decoherence arc in the order a
                                    playthrough delivers it, for the Lab's Story station. Authors no copy
                                    of its own: assembles every chapter from story.ts (PREMISE first) and
                                    worldLore.ts, so a chapter re-read here and met in play can
                                    never drift. Always the Detailed tables, whatever Text Length says. Each
                                    chapter's `plate` names its picture (art/storyPlates/), and its `unlock`
                                    maps onto save state the playthrough already persists
                                    (tutorialTipsSeen/worldLoreSeen/rivalDefeated, and the epochs' state
                                    for the two after-story chapters) -- no progress field of its own
    worldLore.ts                   WORLD_LORE (per-world 2-page history, shown once per save on first entry)/
                                    RIVAL_TAUNTS (per-world 2-part rival gate taunt) -- worldLoreSeen gating via
                                    hasSeenWorldLore/markWorldLoreSeen. WORLD_LORE_BRIEF/RIVAL_TAUNTS_BRIEF
                                    are the Brief versions, same keys and shape; screens read either through
                                    worldLoreFor()/rivalTauntFor(), which fall back to Detailed
                                    -- worldLoreScreens(world, lore) turns a world's two pages into the
                                    screens that play, each with its story plate's id (World 10's page 2
                                    is two: the reveal and the record)
    worldFlavor.ts                  WORLD_FLAVOR -- one short epic-plus-physics paragraph per world, Bloch's
                                    own panel's detail-pane blurb for whichever destination is currently
                                    previewed -- distinct from story.ts's transition
                                    beats and worldLore.ts's once-per-save Decoherence-arc history.
                                    WORLD_FLAVOR_BRIEF is the Brief version, read through
                                    worldFlavorFor() at the Text Length setting
  ui/
    keys.ts                       onKeyPress(scene, key, action) -- a key that acts once per
                                   press, however long it is held, and leaves Ctrl/Cmd/Alt
                                   combinations to the browser. An action that returns true keeps
                                   the press from whatever is bound after it (see "Input" below)
    keyLight.ts                   KeyLight -- the light that the arrows move over what the front panel
                                   or the move menu offers, and that Space or Enter presses; the marks
                                   keepsKeyLight/besideTheRows/passedByKeys/turnsText/hasOwnKeys/mayGiveNothing
                                   (see "The light of the keys" below)
    enemyLine.ts                  enemyLine()/oneLine() -- the name of an enemy behind a line break that
                                   holds only where its offer needs more than one line
    onlyButton.ts                 spaceForOnlyButton(scene, panel) -- Space presses the bright button of
                                   a panel that is only read and has no other (see "Input" below)
    pressGrace.ts                 armPressGrace(ms?)/inPressGrace() -- the moment after a panel or
                                   a scene has taken the place of another in which the buttons
                                   that spend, answer or leave take no press, against the second
                                   press of a double click (see "The press grace" below)
    fullscreen.ts                 fullscreenAvailable()/fullscreenOffered()/isFullscreen()/
                                   toggleFullscreen()/installFullscreenKey()/
                                   installFullscreenButton()/fullscreenCorner()/keepPresses() --
                                   the only place the browser's
                                   Fullscreen API is reached from, so the Settings row, the
                                   F key and the button on a handheld's screen read and move one
                                   state. It sends the whole page and not Phaser's own box, so the
                                   canvas never moves inside a touch and what stands beside
                                   it stays; where a handheld's browser refuses or does not answer,
                                   showHelp() says how else to fill the screen. keepPresses(el)
                                   holds a press on an element of the page back from Phaser, which
                                   listens on the window too: every element laid over the canvas
                                   needs it (the button, its note, index.html's #turn).
                                   fullscreenCorner() is the width the counter leaves for the
                                   button. No save field: a browser
                                   grants fullscreen only inside a user gesture, so a persisted
                                   value could not be restored at boot (see "Lab stations and
                                   settings" below)
    text.ts                       fontPx()/fontScale() -- see "Lab stations and settings" below --
                                   and fitProseToBudget(), the shared fitter for authored prose
                                   whose length the layout can't assume, with pagesOfSentences()
                                   for prose that turns pages at full size (see "Long authored
                                   prose is fitted to the canvas" below)
    mathtext.ts                   makeQuestionText()/makeFormulaButton()/hasMath()/stripMath() --
                                   typesetting for the formulas in the physics questions (see
                                   "Formulas in question text" below): a quiz prompt or answer
                                   marks its formulas with `$...$` and this lays the marked
                                   spans out as real subscripts, superscripts and square roots
                                   instead of literal punctuation
    crispText.ts                  installCrispText() -- every Phaser Text drawn with its top-left
                                   corner on a whole pixel, in both renderers (see "Text on whole
                                   pixels" below)
    translatedText.ts             installTranslatedText() -- looks up every string a Text is given in
                                   the language of the game; `.text` gives back the English
                                   (LANGUAGES.md); drawVerbatim() for the pieces of a formula
    textOnce.ts                   installTextOnce() -- `add.text` draws a label once. Phaser's
                                   constructor draws it again for its padding and its spacings, and
                                   each drawing goes up to the graphics card. Anything new that
                                   wraps `updateText` is installed before it. A label that is laid
                                   out by several setters goes through text.ts's layThenDraw().
                                   In text.ts's justMeasured() every Text is only measured
    gameFont.ts                   loadGameFont()/installGameFont(), GAME_FONT_FAMILY for sentences
                                   and DISPLAY_FONT_FAMILY for headings and buttons (fonts/display.woff2,
                                   a subset of Exo 2 under fonts/EXO2-OFL.txt; LOGO_FONT_FAMILY is its
                                   heavy cut, the game's name only) -- the first is the
                                   monospace face the game ships (fonts/game-*.woff2, a subset of
                                   JetBrains Mono NL under fonts/OFL.txt), made the default family
                                   of every Text, with its ascent and descent computed from the
                                   face instead of measured, and behind it the few characters it
                                   lacks (fonts/symbols-*.woff2, a subset of DejaVu Sans Mono
                                   under fonts/DEJAVU-LICENSE.txt; see "Two typefaces, carried by
                                   the game" below)
    plates.ts                     installTextPlates() -- the background plate of every Text, painted
                                   by its colour (theme.ts's PLATE_*: a button, the primary one, a
                                   chosen or an idle row; any other colour is a flat readout), with
                                   its answer to the pointer. makePrimary() marks a panel's main
                                   button, decorateText() lets a Text draw something with itself
    waveFrame.ts                  addPanelFrame() -- the frame of every panel, a standing wave on
                                   the panel's edge -- and WaveLight, the same light on a chosen or
                                   primary plate. Painted once per size and colour, shared, and
                                   animated by a fade between two phases (see "Panel frames" below)
    qumatessence.ts               addQumatessenceIcon()/addQumatessenceCounter() -- a quantity of
                                   qumatessence as its icon and a number, on an ordinary Text.
                                   setQumatessence() writes the balance,
                                   setQumatessenceBrief() drops the word on a panel
    sceneChange.ts                changeScene() -- covers the screen, starts the next scene under the
                                   cover and lifts it: the fade, a motif before a battle, or the facets
    motion.ts                     stillness(), whether the browser asks for little motion
    motifs/                       The motifs between the road and a fight. motif.ts has the
                                   list of them (registerMotif), one quad over the canvas with a small
                                   program of the graphics card each, closeMotif() over the screen that is
                                   left and openMotif() over the fight. tiling.ts has LATTICES, the list
                                   they are drawn from, and its tiles, bonds and sites (tilingOf).
                                   ahead.ts reads which motif a fight has (motifOn) and where the two
                                   are seen (pictureIn, fightOf), and paints it ahead (paintMotif).
                                   normal.ts has the motif of the normal worlds, golems.ts that of their
                                   golems, and src/ultraquantum/motifs.ts the two of the Ultraworlds.
                                   net.ts draws a lattice that changes, from bonds, sites and tiles that are laid anew
                                   in each frame. last.ts uses it before The Adapted, and
                                   src/ultraquantum/lastMotif.ts before the Core
    theme.ts                      PLATE_*/ON_* (what a label's plate and its text look like:
                                   button, chosen, idle, primary), HUD_PLATE, PANEL_BG (the pass
                                   crossing's fade)/GOLD_ACCENT(_HEX)/REFERENCE_BLUE_GREY(_HEX)/BOSS_RED(_HEX)/
                                   TUTORIAL_CYAN(_HEX)/STORY_LAVENDER(_HEX) -- colors reused for a shared
                                   UI role (a button plate, an "active" accent, etc.) across
                                   multiple scene/panel files. A guardian's own identity color
                                   (their `art/<guardian>.ts` avatar plus their own
                                   `scenes/panels/<guardian>.ts` panel) stays a literal in those two
                                   files instead, since it never appears outside that pair.
```

`game/scripts/gen-docs.mjs` (run via `npm run docs`) is outside `src/` -- it reads
`materials.ts`/`passives.ts` with the TypeScript compiler API (not a normal import,
since `materials.ts` pulls in Phaser at module scope) and regenerates the
`<!-- GENERATED -->` table blocks in the top-level `docs/*.md` files. The tables of
`docs/ultraquantum.md` (`genUltraquantum`) are the exception: they call the formulas of
`src/ultraquantum/rules.ts`, which is without Phaser and is built and imported.

`game/scripts/balance-sim.mjs` (run via `npm run balance-sim`, see
DEVELOPMENT.md's "Balance simulator") is also outside `src/` -- it reads the
same static tables the same AST way, but transpiles and actually imports
`data/balance.ts` (Phaser-free, unlike `materials.ts`) to run the real damage/
economy formulas against three reference player builds across worlds 1-10 and then through
the two post-game epochs, a difficulty-curve sanity check rather than a docs generator.

`game/src/i18n/` is the languages: `index.ts` (`tr`, `say`, `sayCount`, `chooseLanguage`, of which the
last call counts) and one folder per language with its pairs; `HubScene.update` draws the Lab anew once
a chosen language is there; `game/scripts/i18n.mjs` (`npm run i18n`) compares them with the
English in the source. Both are described in `LANGUAGES.md`.

`game/scripts/content-lint.mjs` (`npm run content-lint`) parses the data tables the same
AST way for its consistency checks, and additionally walks every `src/` file's AST for
class properties declared with a definite-assignment `!` and no initializer, flagging any
whose name is never an assignment target anywhere in `src/` -- the `!` is what stops `tsc`
from checking, so an unassigned one reads as `undefined` at runtime with no diagnostic.

`game/scripts/lib/` holds what the browser scripts share: `harness.mjs` (`startGameServer`,
`launchChrome`, `detectChromeBin`, `sleep`) and `game-page.mjs` (`jumpToScene`, `clickText`,
`until`, `frames`, `panelOverflow`). A new script that opens the game starts from those two.
`game/scripts/gate.mjs` (`npm run gate`) chains the checks to run before a push, and
`game/scripts/check-the-checks.mjs` plants faults to prove `component-check` can fail; both are
described in DEVELOPMENT.md's "Full-playthrough and component checks".

`game/scripts/guide.mjs` (`npm run guide`) and `game/scripts/guide-web.mjs` (`npm run guide:web`)
build the player's guide as a book and as a web page, both from `buildGuide` in
`game/scripts/guide/pages.mjs`, with the facts of `guide/facts.mjs` (the game's own modules,
imported in Node behind a stand-in for Phaser) and the pictures of `guide/art.mjs`. They are
described in DEVELOPMENT.md's "Building the player's guide".

`game/scripts/promo.mjs` (`npm run promo`, see DEVELOPMENT.md's "Capturing the promotional
video") drives the dev build the way `shots.mjs` does, on a hand-stepped loop, and reaches
into `src/` for three hooks: `music.renderScore` for the scores, `music.getSfxBus` for the
sounds of what it records, and the Phaser module the game loaded (found by its URL) for the
question shuffle. Its raster above the canvas's size is the
game's own display scale, pinned with `?scale=N` (`art/displayScale.ts`).
Its cut and wording are the `CUT` and `SHORT_CUT` tables, and its lettering is drawn by
`game/scripts/promo-cards.html`.

`game/scripts/art-sweep.mjs` (`npm run art-sweep`, see DEVELOPMENT.md's "Art-builder input
sweep") is the one script that imports `src/` modules for real rather than parsing them:
it drives the running dev build in headless Chrome and calls every art builder
(`makeBossCrystal`, `makeCrystal`, the `make<Name>Avatar` set, `playAttackEffect`/
`playFlightEffect`/`playTargetEffect`) over every input the data tables admit, asserting no
throw. It exists
because `BattleScene.transmuteAdapted` is the only runtime path that feeds a randomly
picked `Material` into an art builder, so any input a builder can't handle surfaces at
World 10's Adapted and nowhere else.

## Data model (`data/types.ts`, `data/materials.ts`)

- A **Material** is a crystal: `name`, `type` (`MaterialType`), `color`, `variant`
  (the compound's crystal habit -- see STYLE.md's "Crystal sprites"), `moves` (string ids into `MOVES`), an optional
  `shortName` (a short chemical-formula/acronym form, e.g. "MnO", "YIG" -- only set where one's
  genuinely worth authoring; `materials.ts`'s `materialDisplayName()` is the one consumer today,
  Qumatex's "Name (ShortName)" line), and an optional `hybridParents` (`HybridParents`, both parents' own
  `color`/`variant`, set by `combineMaterials`, and two optional fields that only the Fibonacci
  crystals of `ultraquantum/fibonacci.ts` set, a `third` body and the marks of the parent's sheet, `sheetA` -- see below and STYLE.md's "Crystal
  sprites" section). No `maxHp` field -- HP is never intrinsic to a crystal, see "Max HP" below.
- `crystal(name, type, moves, hueStep?, variantOverride?, shortName?, colorOverride?)` is the
  `WORLD_CRYSTALS`/`WORLD_RIVALS` row builder -- adding a `shortName` to an existing call while
  leaving `hueStep`/`variantOverride` at their defaults means passing `undefined` for those
  positionally rather than omitting them (matches the existing pattern for `hueStep` alone).
  `colorOverride`, when given, replaces the whole `hueShift(look.color, hueStepDegrees(hueStep))`
  computation
  with that exact color -- every `WORLD_RIVALS[1-8]` entry uses it, since none of their
  lore-described looks (a specific real-world hue/darkness) reduce to a rotation of the type's
  own hue. Those calls build the override with `shade()`/`darken()`/
  `blend()`/`hueShift()` (`art/colors.ts`) over a raw `TYPE_LOOK[type].color` hex literal rather
  than a `TYPE_LOOK[type].color` property read, and never a bare negative-number literal (use
  `darken(color, amount)`, not `shade(color, -amount)`) -- both `scripts/content-lint.mjs` and
  `scripts/gen-docs.mjs` parse this file with the TypeScript compiler API rather than importing
  it (materials.ts pulls in Phaser at module scope) and walk every `crystal()` call's arguments
  as literal AST nodes; their literal-reducers don't handle a `PropertyAccessExpression` or a
  `PrefixUnaryExpression`, only literals and calls/`new` built from those.
- The player is not a separate class -- `PLAYER_MATERIAL` is just one `Material` row (currently
  Silicon, `type: 'semiconductor'`). Its starting `moves` is the tutorial loadout; moves actually
  available in battle also depend on the registry's `unlockedMoves` (grows via Noether's shop).
- `WORLD_CRYSTALS: Record<world, Material[]>` -- wild-encounter pool per world, pulled via
  `getWildPool(world)`. `WORLD_RIVALS: Partial<Record<world, Material>>` -- the one gating
  fight per world, pulled via `getRival(world, rival9Type?)`; it has a fixed entry for every
  world except 9, whose rival is built on the fly instead (see "Rival/boss fights" below) --
  `getRival` still returns a `Material` for all ten worlds either way.
- `MOVES: Record<id, Move>` -- every move is named after the quasiparticle that carries it
  (Phonon Beam, not "Thermal Attack"). `class: MoveClass` drives the attack-effect
  shape/color (`art/attackStyles.ts`'s `EFFECT_STYLE`) and `MOVE_COMPATIBILITY`; `power`
  climbs with how unconventional that quasiparticle is (DESIGN.md §3), not per-move balance
  tuning in isolation.
- `canHost(defenderType, moveClass)` -- does the defender's own `MOVE_COMPATIBILITY` list
  include this class at all; the sole type-interaction check battle damage uses (DESIGN.md
  §4's "quasiparticle mismatch" 2x). There is deliberately no separate strong/weak
  `TYPE_CHART` + `effectiveness()` stacked on top of this -- don't add one (it would be an
  unplaytested second system) without updating DESIGN.md §3/§4 and STYLE.md's
  battle-log/move-menu sections together.
- **`MOVE_COMPATIBILITY` gates both offense *and* defense at once -- a gotcha worth
  remembering before adding a new `MoveClass`.** The same table backs `compatibleMoves`
  (what the attacker can use) and `canHost` (whether the defender takes the mismatch 2x), so
  leaving a new *attack* class off every type's list doesn't make it "unavailable," it makes
  every defender mismatch against it -- a silent, permanent 2x stacked on top of whatever
  bonus the move's own mechanic already applies. `'screening'` (Kondo's five self-buff
  moves) is the one class this doesn't apply to at all: it's deliberately left off *every*
  type's list, since a self-buff never attacks in the first place -- `BattleScene.resolveHit`
  routes it to `resolveSelfBuff` before `canHost` is ever checked, so it's simply never
  gated, not "always compatible" the way Phonon Beam's universal-but-still-checked class is.
  `getBattleMoves` (`data/materials.ts`) mirrors this: a `KONDO_MOVE_IDS` entry is surfaced
  purely by whether it's the active `kondoActiveMove`, never intersected with
  `compatibleMoves`. Landau's two Analytic
  moves (`skyfallBeam`, `groundEruption`) and Skłodowska-Curie's two Ultimate moves
  (`ultimateMeteor`, `ultimateNova`) reach the same "usable from any form, never mismatches"
  result without needing a class of their own -- their static `class` defaults to `'phonon'`,
  the same universal class every crystal's own lattice already grants Phonon Beam, and stays
  there until the player tunes it via the relevant guardian's picker (`getTunedMoveClass`, see
  "Guardians" below). Decide any new class's `MOVE_COMPATIBILITY` membership on purpose, not by omission.
- Per-type look lives in `TYPE_LOOK` (base color + variant, exported); individual compounds
  of the same type get `hueShift(color, hueStepDegrees(hueStep))` so siblings (Iron vs. Cobalt)
  read as a
  family (every rival golem opts out of this via `colorOverride` instead -- `WORLD_RIVALS[1-8]`
  with a hand-picked literal each, World 9's `rival9Golem` by blending its rolled
  type's own `TYPE_LOOK` base halfway to a tarnished grey so the color tracks the roll, see
  `crystal()`'s own entry above), *and* (rendering-side, not stored on the `Material` itself) `art/crystals.ts`'s
  `jitterFor(material.name, ...)` gives each one its own hue/rotation/stretch/sparkle
  variation so same-type siblings don't render as one recolored shape reused across every
  compound of that type -- see STYLE.md. `TitleScene`'s showcase row is the one consumer
  outside `data/materials.ts` itself so far (and the one place that skips per-compound jitter,
  since it only has a `MaterialType` to draw from, not a specific compound name). A compound whose
  own lattice differs from the structure its type's `TYPE_LOOK` entry assumes states its own
  habit via `crystal()`'s `variantOverride` param (wurtzite GaN → `'prism'`, rhombohedral
  Bi₂Te₃/BiFeO₃/GeTe → `'rhombohedral'`, Graphene/CrI₃ → `'layer'`; see STYLE.md). Every
  habit is one body. Extra pieces in a crystal are the visual language's two reserved words,
  neither of them a `CrystalVariant`: two co-equal offset bodies joined by a bright seam (three
  sheets one above the other for a Fibonacci crystal) are a Majorana fusion, drawn from `hybridParents`; one small guest seated in a full-size host's base
  is Anderson's doped look, drawn from `makeCrystal`'s `opts.dopant` -- see STYLE.md for both.
- `combineMaterials(a, b)` (Majorana's hybrid fuser, §5) looks up `hybridRecipeResult(a.name,
  b.name)` -- a curated, named parent-pair catalog (`HYBRID_RECIPES`), not a type-derived
  result -- and spreads that recipe's own authored `Material` (name/type/color/moves all
  fixed on its `WORLD_CRYSTALS` entry, not computed here), adding only `hybridParents` (both
  inputs' own `color`/`variant`, sorted the same way the lookup itself is order-independent) so
  `makeCrystal()`'s `opts.hybrid` can render an actual fused mixture on top of the recipe's own
  base look (see STYLE.md). Every `HYBRID_RECIPES` result carries the same field from module
  load, so a wild hybrid met in World 10 renders identically to a player-fused one. The field
  is optional because an ordinary single-compound crystal has no parents; a `playerForm`
  restored from a save without it gets it back from the roster in `loadSave()`, so a hybrid
  is always drawn fused.

## Cross-cutting patterns (reuse these, don't reinvent)

- **Text in any language.** Text is written in English where it is used, and a whole sentence, a
  name or a paragraph needs nothing more: it is looked up when it is drawn. A sentence put together
  from pieces goes through `say('Learn {name}', { name })` or `sayCount` (`i18n/index.ts`), never
  through a template string, and a list sorted by name uses `byShownName`. State, saves and
  comparisons stay in English. `LANGUAGES.md` has the rest.

- **Registry-then-persist.** The Phaser registry (`this.registry`/`game.registry`) is the
  runtime source of truth every scene reads/writes; `data/save.ts`'s `persistFromRegistry()` is
  called after *every* mutation that should survive a reload (token pickup, move purchase, stat
  upgrade, rival defeat, battle outcome, transmutation) rather than only at fixed checkpoints.
  `TitleScene` is the only place that loads localStorage *into* the registry. Any new persistent
  state should follow this same registry-first, persist-on-mutation shape and get added to
  `data/save.ts`'s `SaveData`/`defaultSave()`/`persistFromRegistry()` together.
- **World sprites.** Wild-encounter crystals, qumatessence pickups, every guardian's overworld
  avatar (Noether, Bloch, Dresselhaus, and every other guardian alike), the goal-tile boss, and
  the two world-door landmarks all share one `WorldSprite` projection/wander/bob system in
  `OverworldScene` (`updateWorldSprites`) rather than bespoke per-kind code -- a new NPC or
  landmark should spawn through the single unified `OverworldScene.spawnGuardianSprite` (looked
  up from `WORLD_GUARDIANS`) pattern, not a bespoke `spawnXSprite` per guardian.
  A `WorldSprite` carries two vertical offsets and they mean different things: `size` is how far
  its art reaches *above* its container origin (what the name label rides on), and `foot` is where
  its own ground contact sits *below* that origin. `updateWorldSprites` lands `foot` on the
  projected centre of tile `(x, y)`, raised by the height of the land there (`riseAt`), so every
  landmark stands on its tile the way the player's
  avatar does. It is projected with `projectStanding`, so one that the player has passed goes on
  below the frame with its tile, and fades over `PASSED_TILES` behind, since a guardian reaches up into the frame from any distance. Art that carries a contact shadow exports the offset it drew that shadow at
  (`art/boss.ts`'s `BOSS_FOOT`, `art/passBoard.ts`'s `BOARD_FOOT`) rather than the caller guessing;
  art that deliberately hovers (a qumatessence cloud, a guardian adrift) passes `foot: 0`.
  Anything whose art actually *meets* the ground also sets `still`, which turns the wander and
  bob off -- see STYLE.md's "The contact rule." The
  player's avatar is not a `WorldSprite` -- it is drawn at one fixed screen position -- but obeys
  the same rule via `CAMERA_BACK_TILES`: the camera sits that far behind the player's tile, and
  `PLAYER_GROUND_Y` is the projection of the player's own tile centre, so the fixed avatar and
  the scrolling ground agree on which tile the player occupies. Every depth handed to
  `projectTile` is measured from the player's tile, which is where that constant gets applied;
  a new caller should not add it itself.
- **The Lab's two signals** (`HubScene`). `WORLDS.md` §4's "The Lab" is the spec: the room says
everything else by absence, so only two things in the picture carry meaning. A third signal,
music keyed to the player's progress, is in the spec and is not built.

- **The sign on the door wears the current destination.** `HubScene.doorLand()` gives its colours
  (`LandColors`, the `ground`, `path` and `hillColor` of a biome): the world the travel panel
  currently has selected, on the road that panel shows (`blochRoad`), else the door's own target (the
  resumed world, or the frontier). On the ultraquantum road they come from the edition's
  `landColors(world, light)` (`ultraquantum/look.ts`), which reads the three colours off that
  world's own ramps, and the way back to the Ultralab has the ones of its floor.
  `art/labMotifs.ts`'s `makeRoadMotif(scene, size, land)` builds the road over the hill, and
  `paintRoadMotif` paints it again for another land in the container it has, after which
  `HubScene.bakeMotif` bakes it as it does any station's. The live half is `blochPreview`: it is a
  getter/setter pair on `HubScene` rather than a plain field, so `panels/bloch.ts` moving its selection re-colours the sign in the same gesture,
  with no refresh call for the panel to remember. `closeDialogue()` clears it, which returns the
  sign to the door's own destination.
- **The accent lighting is the player's crystal.** `art/labRoom.ts`'s `LabRoom` is the room as two
  paintings: `lab-room`, the structure in its own colours, and `lab-light`, everything that reads
  as *light*, painted in white, added on top and tinted with `playerMaterial.color`. So
  `applyPlayerForm` re-lights the room after a transmutation with `LabRoom.relight(color)`, which
  sets a tint and paints nothing.

**Panel/dialogue UI.** Every overlay (wild encounter, guardian panels, rival gate, Hub's
  Qumatex panel, the Lab's own stations) is the same `addPanelFrame`
  ("Panel frames" below), with the light blue of `ui/theme.ts`'s `MENU_BORDER`: a new panel passes that to
  `addPanelFrame`, and says whose it is by its title and picture. Only what is a signal and not a menu
  has a colour of its own: red `0xff6666` = rival gate (`showRivalEncounter`'s
  two-part taunt), `0xff5a7a` = the title's erase confirmation, the battle's nameplates, boss banner
  and turn rings.
- **What an open panel does to the screen is decided in one place per scene**
  (`scenes/panels/scrim.ts`), not by the panel. `dialogueContainer` is a getter/setter pair on both
  `OverworldScene` and `HubScene`, and every write to it goes to that scene's `PanelChrome.sync`: a
  container assigned while none was open puts the scrim up (one full-canvas rectangle named
  `SCRIM_NAME` at `SCRIM_DEPTH`, directly under the panels' own depth `100`), hides the HUD labels
  the scene handed it and the qumatessence counter (`tokenText`), and brings the counter back above
  the panel if qumatessence is spent in it; `undefined` undoes all of it. A panel says it spends by
  being marked with `showBalanceOver(container)`, which `guardianHeader.ts`'s `renderGuardianHeader`
  does for every guardian's panel (the lore-only fallback passes `trades: false`); every purchase in
  the game is made in one of those ten, so a new guardian panel gets the counter by opening with the
  shared header and a new panel of any other kind is read without it. A panel that rebuilds itself
  (a page flip, a change of type) clears the container and assigns a new one inside the same frame, so
  the screen under it looks the same from one frame to the next. So a new panel gets the scrim by
  doing what every panel already does (assign `scene.dialogueContainer`, close through
  `closeDialogue`/`destroyPanel`), and a new HUD label that stands on screen all the time joins the
  list its scene passes to `new PanelChrome(...)` in `create()`. Three marks set on a panel's
  container change what the screen does under it: `keepWorldLit(container)`, set before the
  container is assigned, leaves the scrim off (the finale, read over the worlds it speaks of), and
  `sync` reconciles the scrim against it on every write, so two panels that hand over to each other
  need not agree. `keepUntilAnswered(container)` is for a question that is already paid for: the
  Lab hint of a touchscreen is off there, and Enter leaves from no panel. Feynman's ultraquantum offers set it on
  each ordering question, which is itself the `dialogueContainer` while it is asked
  (`showOrderingQuestion`'s `open`): what stands outside of that container counts as behind the
  panel (`ui/plates.ts`'s `standsBehindPanel`), so it does not light up and takes no touch beside it. `PanelChrome`'s optional fourth argument is a label that is also a tap target with
  no key behind it (the overworld's Lab hint with the touch controls up): it stays above the panel
  while its own box is clear of what the panel lays out, and its box then counts as taken when the
  counter looks for a corner. `dialogueContainer` rather than `dialogueActive` is the signal because
  `dialogueActive` is the overworld's wider movement lock (the pass crossing holds it with no panel
  up) and the Lab's panels do not all set it. Under a panel without a mark, and in a scene without a tap
  target, nothing is measured. While a marked panel is open the counter is placed
  every frame (the scene's `postupdate` event) against what the panel holds at that moment, since a
  panel is filled in after its container is assigned and rebuilds parts of itself on every row
  picked: inside the panel's own top-right corner without a plate (`IN_PANEL_PLATE`), else the
  canvas's top-right corner (`fullscreenCorner()` further in, beside a handheld's full screen
  button), if no piece of the panel other than the background comes within
  `COUNTER_CLEARANCE` of it, else the two bottom corners at the counter's own margin from the canvas
  floor (right, then left), else the same two flush against the floor, else the first clear height down the
  panel's right edge (`putInPanel` again), else hidden. It shows the
  icon and the number alone there (`setQumatessenceBrief`), and goes back to its home at the top
  left with the word when the panel closes. Outside the panel its plate is `RIDER_PLATE`, opaque.
  The background is taken to be the largest measurable piece, the one that encloses the rest.
  `Graphics` have no bounds and are not seen by this, which is why the top-left corner, its home and
  where a guardian's drawn portrait stands, is not a candidate. The one opening that takes no scrim
  is a panel over the pass crossing's own full-canvas fade (`OverworldScene.passFade`, the
  between-worlds story beat): the fade already covers the world, so `sync` is told `covered`, and
  the counter goes with the rest of the HUD. `BattleScene` has no `dialogueContainer`; its three
  read-me panels (`renderQuestionPanel`, `renderStagePanel`, `showSummary`) call `setScrim`
  themselves, outside the shrink-to-fit loops that build and discard trial containers.
- **Guardian panels live in `scenes/panels/<guardian>.ts`, one file per guardian, not as
  methods on `OverworldScene`.** Each exports a `show<Guardian>Panel(scene: GuardianPanelHost)`
  (or, for Bloch, `showBlochHub`) that the `WORLD_GUARDIANS` table's
  `open` field calls directly (`open: (s) => showDresselhausPanel(s)`), replacing the older
  `open: (s) => s.showXPanel()` shape from when every panel body lived on the class itself.
  `GuardianPanelHost` (`OverworldScene.ts`) is the interface every panel file is actually
  written against, not the concrete `OverworldScene` class -- both `OverworldScene` (a
  guardian met mid-walk) and `HubScene` (the same guardian reopened by clicking their own
  avatar in the Lab, `HubScene.spawnGuardianAvatars`) implement it, so a guardian's
  panel renders identically -- same shop, same state, no scene transition -- regardless of
  which of the two scenes the player actually opened it from. A panel-specific helper only that
  one guardian calls (e.g. Noether's own `renderShopMoves`) moves
  into the same file as a plain (non-exported) function taking `scene` as its first param; a
  helper more than one guardian calls (or written generically enough that a future guardian
  plausibly could) gets its own file under `scenes/panels/` instead rather than living in either
  guardian's file -- `tunableMoveShop.ts`'s `hostableClasses` (below) is the current example.
  `guardianHeader.ts`'s `renderGuardianHeader` is the block every one of those
  panels opens with -- that guardian's own avatar at `PORTRAIT_SCALE`, standing in its own column
  at the panel's left edge, with their opening line beside it (STYLE.md's "Guardian panel
  headers") -- called by all ten plus `OverworldScene.showGuardianLore`, which is the fallback a
  guardian added before its own mechanic is built lands on. It takes `panelWidth` as a parameter,
  since the panels are not all one width, and sizes the intro itself: the line is drawn at the
  ordinary text size (`INTRO_BASE_PX` through the preset) and shrunk in whole-pixel steps until it
  fits beside the portrait, never below `INTRO_FLOOR_SCALE` (`1.15`), so no panel caps its own
  intro and a Brief line reads at full size where a Detailed one gives up pixels. It makes no
  sound: `playGuardianChime` belongs to what opens a panel (`OverworldScene.openGuardian`, the
  Lab's guardian avatars), since a panel rebuilds itself on every click. `listDetail.ts`'s own
  `renderListColumn` (with its optional `badgeFor` row-icon hook)/`renderMoveDetailHeader`/
  `renderSelfBuffMoveDetailHeader`/`renderCloudDetailHeader`/`renderPassiveDetailHeader`/`renderStatusAndConfirm`/
  `insertColumnDivider`/`renderWayOut`/`drawPane`/`destroyPanel` (see the file-tree entry above)
  is the genuinely multi-caller case, shared today by Dresselhaus/Anderson/Majorana/Noether/Kondo/
  Franklin/Feynman's own
  panels plus HubScene's Qumatex panel (the paginated-left-column shape) and by Landau's/
  Skłodowska-Curie's own panels (the bespoke always-both-visible two-column shape). Both
  Landau's and Skłodowska-Curie's panels also share `tunableMoveShop.ts`'s
  `hostableClasses` -- which quasiparticles the player's *current* form can host (`canHost`),
  which each lists as the entries under whichever of its moves is open in its own two-level left
  column, rather than folded into either guardian's own file, the same shape a
  future guardian selling another tunable move could reuse. Their pricing models still differ --
  Skłodowska-Curie's per-class-unlock cost is fundamentally different from Landau's flat
  one-time move purchase (see "Guardians" below) -- so each panel keeps its own
  `buyLandauMove`/`retuneLandauMove` or `pickUltimateClass` commit logic; only the picker's
  own row-packing/rendering is shared.
  Genuinely cross-cutting dialogue infrastructure -- `addDialogueButton(At)`,
  `addQuestionButton` (its quiz-answer sibling, see "Formulas in question text" below),
  `renderPagedButtons`, `renderFarewellFooter`/`renderCancelFarewellFooter` (the latter's
  two-button "Never mind"/"Farewell" row, for a guardian panel with a pending two-step pick --
  Anderson's dope-in choice), `closeDialogue`, state accessors like
  `getUnlockedMoves`/`getDefeatedMaterials`/`getVisitedWorlds`/`isSuperpositionMode`, `world`/
  `advanceToWorld` (Bloch's own travel action), every guardian's
  per-panel pagination/selection
  field (`shopTab`, `blochPage`, `dresselhausPage`, `majoranaPage`,
  `andersonPage`/`andersonSelection`/`andersonMovePage`, `feynmanPage`/`feynmanPreview`,
  `noetherMovePage`/`noetherStatPage`/`kondoMovePage`/`landauClassPage`/`curieClassPage`), each list+detail
  crystal-, move-, stat-, or (Bloch's own) world-pick step's own transient "which row is currently
  previewed but not yet
  committed" field (`dresselhausPreview`, `andersonHostPreview`, `majoranaPreview`,
  `noetherMovePreview`/`noetherStatPreview`/`kondoMovePreview`/`landauMovePreview`/`curieMovePreview`/
  `blochPreview` -- the last one `number | null`, a world number rather than a
  crystal/move name string -- distinct
  from `andersonSelection` above, which holds the already-*committed* host choice; Majorana/
  Kondo/Bloch have no such committed-choice field of their own, since each
  panel is a single browse step and its own preview field alone -- holding the previewed
  *hybrid result's*/*move's*/*world number's* name -- drives its whole detail (or, for Bloch,
  status/confirm) pane (Kondo's own committed choice,
  which of its five moves is actually usable in battle, lives in registry/save
  `kondoActiveMove` instead, written by the detail pane's own confirm button -- the same
  "browsing is free, committing is the confirm button" split every other list+detail panel
  uses -- with Superposition Mode's `applySuperpositionUnlocks` additionally seeding it to a
  random one of the five while it's still unset)) -- Landau's and Skłodowska-Curie's own
  panels have no pagination/preview field of their own at all, since each always renders both of its two fixed moves at once rather than
  browsing a candidate list -- and the player-form
  mutator `applyPlayerForm` (shared by Dresselhaus's `transmuteInto` and Majorana's
  `becomeHybrid`, both plain functions in their own panel file) and its narrower companion
  `refreshPlayerCrystal` (redraw the player's crystal without changing its form -- Anderson's
  dope, see "Player form" below; in World 10 it also rebuilds the mirror ghost's silhouette,
  see "Off-path terrain materials") -- is each
  member of `GuardianPanelHost`, implemented as public (not `private`) methods/fields on both
  `OverworldScene` and `HubScene` independently (not a shared base class), since panel modules
  living outside either class can't reach a `private` member and Phaser scenes don't share a
  common non-`Phaser.Scene` ancestor to hang shared state on. `HubScene`'s own copies of this
  infrastructure (`world = 0`, never a real built world so Bloch's own "exclude the world I'm
  in" filter excludes nothing; `qumatessence`/`playerMaterial` mirrored from the registry the
  same way `OverworldScene.create()` does; `advanceToWorld` a genuine `changeScene(this, 'Overworld',
  { world, regenerate: true, ... })`, since a guardian panel's own explicit travel action, e.g.
  Bloch's destination rows, is still real travel) live next to `HubScene`'s existing duplicated
  dialogue primitives (`addDialogueButtonAt`, `closeDialogue`, `addButton`). This
  public-instead-of-private, duplicated-instead-of-shared tradeoff is deliberate: it's the cost
  of splitting a god-object scene into per-guardian files, and of letting the Lab host the same
  panels as the overworld, without a much larger shared-base-class redesign, not an invitation to
  reach into either scene's internals from unrelated code. A new panel-only helper should default
  to `private` and only widen to public (and join `GuardianPanelHost`, implemented on both
  classes) if a panel file genuinely needs to call it from outside the class.
- **Guardian avatars.** One builder per guardian in its own file: `art/noether.ts`'s
  `makeNoetherAvatar()`, `art/bloch.ts`'s `makeBlochAvatar()`, `art/dresselhaus.ts`'s
  `makeDresselhausAvatar()`. Never a shared parameterized builder -- each guardian needs to read as
  visually distinct. What they share is the brush and the layers (`art/guardians/`), not the design. Distinct from the guardian *panel* files above (`scenes/panels/`, the
  shop/dialogue UI) -- the avatar builder only draws the little floating figure, used by
  the panel (for its header portrait), by `OverworldScene.spawnGuardianSprite` (the
  wandering overworld landmark), and by `HubScene.spawnGuardianAvatars` (the clickable figure
  standing in the Lab), each at its own `scale`.
- **Attack-effect anchoring: each side resolves its own position, live.** `playAttackEffect`'s
  `from`/`to` are `EffectAnchor`s (`art/attackAnchors.ts`), not copied points, and every draw
  function reads `.x`/`.y` off one of them on every tween tick. So the attacker's half of an
  effect (`playWindup`) and the target's half (`playImpactShockwave`, `playBeam`,
  `playEruption`, every meteor/nova phase) are each computed from one crystal alone, with
  nothing shared between them -- move either crystal and its own half follows on its own.
  `BattleScene` holds one anchor per side (`playerAnchor`/`opponentAnchor`, built with
  `followAnchor(() => this.playerCrystal)` -- a thunk to the *field*, so `transmuteAdapted`
  replacing `opponentCrystal` mid-effect keeps being tracked), and passes them to both
  `resolveHit` and `resolveSelfBuff` (which passes the caster's own anchor as both `from` and
  `to`). The one place information legitimately crosses sides is *aim*: a travelling shape
  latches its origin once at launch (`latchAnchor`) while its
  destination stays live, and `playRing` samples both once to place its origin. Anything new
  that positions a battle effect relative to a crystal should take an anchor the same way
  rather than reading a fixed field coordinate -- `PLAYER_POS`/`opponentPos` stay what the
  static field furniture (HP bars, ground shadows, where a crystal is first placed) is laid
  out from, not what effects follow.
- **Attack effects keyed by MoveClass**, not by move id -- adding/removing a move never touches
  the shape/timing code, only adding/removing a whole `MoveClass` does (update `EFFECT_STYLE` in
  `art/attackStyles.ts` and `MOVE_COMPATIBILITY` in `data/materials.ts` together). Two
  deliberate exceptions, both `Record<moveId, AttackShape>` lookups consulted in the same order
  (`ANALYTIC_SHAPES[move.id] ?? ULTIMATE_SHAPES[move.id]`) before falling back to
  `EFFECT_STYLE`'s per-class shape: `ANALYTIC_SHAPES` overrides the shape for Landau's two
  moves (`skyfallBeam`, `groundEruption`), and `ULTIMATE_SHAPES` overrides it for
  Skłodowska-Curie's two (`ultimateMeteor`, `ultimateNova`) -- both since these moves want their
  own silhouette regardless of whichever ordinary quasiparticle class each is currently tuned
  to. `BattleScene.resolveHit` passes the resolved override as `playAttackEffect`'s
  `shapeOverride` param. A future class wanting the same per-move variety should reuse this
  pattern rather than inventing a second override mechanism.
- **Discovery vs. defeat tracking.** Two separate registry/save lists, both excluding rivals
  (gate encounters, not collectible materials): `discoveredMaterials` (`OverworldScene.recordDiscovery`, written on
  first wild *encounter*, feeds the Hub's Qumatex) and `defeatedMaterials`
  (`BattleScene.endBattle`, written on an ordinary wild *win*, feeds Dresselhaus's transmutation
  panel). Don't conflate them -- a material can be encountered without being defeated.
- **Vectors are tessellated once.** Phaser turns a Graphics' command list into triangles
  again on every frame it renders, and pushes a shape object's triangles into the batch one
  call at a time. Under WebGL the game does neither. `art/graphicsCache.ts`
  (`installGraphicsCache()`, in `main.ts`) wraps the WebGL renderer of `Graphics` and of the
  path shapes: an object renders through Phaser on the first frame of a given state, and if
  the state is unchanged on the next, Phaser's renderer is run once with the object's transform
  set aside and its vertices are copied out of the batch rather than drawn. From then on a
  frame is those vertices through the object's current matrix. This holds for both of the pipelines
  that Phaser draws by, the one it takes on a computer and the one it takes on a phone. The state is the command list
  for a Graphics (its length, and a count of `clear` calls) and the path, colours, line width
  and origin for a shape; alpha is part of it, so the copy is retaken once an object has rested
  at a new alpha for `SETTLED_FRAMES` frames and scaled while it fades, only ever down: a fade that rises above the alpha
  of its copy has one taken at full alpha and scales from that. An object that changes every
  frame never gets a copy, and neither does one filled from a texture or one of more than 262144 vertices
  (`MAX_KEPT_VERTICES`); art larger than one batch is taken a batch at a time. So a new sprite is built from Graphics and shapes as before and costs a matrix
  multiply a vertex; what still matters is how many vertices it has, and that anything redrawn
  every frame is tessellated every frame. For that case there is `art/fastGraphics.ts`:
  `addFastGraphics(scene)` returns a Graphics whose drawing calls write their triangles
  directly, with no command list, and whose frame is one block copy. `OverworldScene.worldGfx`
  is one (a `LandLayer`, which also keeps the rows of the land that do not change in the graphics card's
  memory, see "Overworld terrain rendering"), and `mirrorNet` (World 10's
  reflection in the event horizon, a few hundred links and nodes redrawn on every frame the
  disc is in view) is another. It supports the path, fill
  and stroke calls and refuses the transform stack, `lineGradientStyle` and `strokeTriangle`
  in a dev build. Both give the triangles a plain Graphics would, arcs at `art/arcs.ts`'s
  count included, and both stand down under
  the Canvas renderer, which fills paths natively. `?vectors=phaser` loads the game with
  both off, and `window.__vectorCache(false)` turns the cache off in a running dev build:
  the reference a frozen frame is compared against (DEVELOPMENT.md's "Checking the vector
  layers").
- **Painted-once art is baked.** Tessellated once or not, a stack of large translucent
  layers is still filled again on every frame,
  so art drawn once and then left alone goes through
  `art/bake.ts`'s `bakeLayers` once it is finished: `BattleScene.drawBackground` bakes
  the sky, the stars and all of the land (`BACKDROP_TEXTURE`), `HubScene.bakeMotif`
  bakes each station motif's line art in its own slot in the motif's container
  (`lab-motif-<slot>-<n>`), and `TitleScene.create` bakes the title's sky together with its
  Qumatuomi map (`title-backdrop`). What moves stays live on either side of the
  image: the battle's drifting haze and HUD-side frame shade, and the title's star network. `bakeLayers` refuses (in dev) a layer that blends
  other than normally -- for a container, any child that does -- or that sits in a translucent
  container, since neither flattens into the same picture (STYLE.md's cost rule says why). A
  translucent container passed as a layer itself is fine: the bake draws it as the screen does,
  its alpha reaching each child's fills one at a time, which is how the title's faint map is
  baked -- over the opaque sky in the same texture, so every fill lands on what it lands on
  live. `scripts/component-check.mjs`'s context-loss test checks that every baked
  texture comes back with its pixels. A baked texture lives exactly as long as the image showing
  it, so a scene that is not running holds none; each bake site takes a key of its own.
- **Two renderers.** A machine with a GPU draws the game with WebGL; one without draws it with
  Phaser's Canvas renderer (`main.ts`'s `chooseRenderer`), taught by `art/canvasRenderer.ts` to
  draw gradients, tints and masks as WebGL does. Anything new has to look right on both, which in
  practice means staying inside what that module covers: gradients (`fillGradientStyle`) only
  on `fillRect`/`fillTriangle`, never on a path; tints (`setTint`, `setTintFill`, a particle
  emitter's `tint`) whole-object, not per corner, and a tint that changes in every frame masked with
  `tintMask(scene)`, because each colour of a picture is a copy of its own under Canvas, as large as
  its frame, and the module keeps 12 million pixels of them; and none of Phaser's WebGL-only features --
  pre/post FX pipelines, custom shaders, bitmap masks, `lineGradientStyle`. The one exception is the
  overworld's land, whose `LandLayer` has a shader of its own, and which `drawLevelLand` draws whole under
  Canvas. Geometry masks and
  the ADD/MULTIPLY blend modes have Canvas equivalents and are fine: a mask may be drawn from
  several fills and strokes and may sit on an object inside a container. `component-check`'s Canvas
  parity test compares sky, floor and a tinted glow across the two, its `canvas renderer: the tints of
  the last fight` counts the copies painted a frame where the most tints are shown, and
  `npm run frame-cost` measures both.
- **Drawn at the display's resolution.** Layout, input and every coordinate are in game
  pixels on the 854x480 canvas, and the scale manager stretches that canvas over the window;
  `art/displayScale.ts` makes the stretched frame be drawn with the window's own pixels. The
  display scale is the size the canvas is shown at, in device pixels, over the canvas's own
  (about 2.25 on a 1080p window), held between 1 and `MAX_DISPLAY_SCALE`. Four things follow
  it and nothing else changes: the canvas's drawing buffer; WebGL's viewport and scissor,
  multiplied while the screen is the bound target (recorded as Phaser asks for them and
  applied at each draw, since Phaser sets a viewport before binding its target as often as
  after); every `Text`'s `resolution`, at the scale rounded up to a whole number; and
  `art/bake.ts`'s texels per game pixel, the same whole number, except for a bake a camera
  zooms out on (the battle arena, `bakeLayers`'s `deepestZoom`), which takes the scale rounded
  down where rounding up would leave it more than two texels per drawn pixel at that zoom. It follows the display only under WebGL on a
  real GPU. The Canvas renderer and a software WebGL stay at 1, where a frame's cost grows
  with its pixel count; `?scale=N` pins a scale under WebGL whatever the hardware (how
  `scripts/promo.mjs` renders at full HD) and `?scale=auto` follows
  the display on a software WebGL too. A machine whose frames run slow (under about 48 a second
  for two spells of 150 frames, or under 33 for one) is
  first tried at scale 1 for a few seconds: if they are clearly quicker there, the scale was the cost,
  and its ceiling drops to the whole scale below the slow one for the session (and can drop
  again); if they are about as slow at 1 (a 30 Hz display, a browser's energy saver, a CPU that is
  the limit), the scale goes back to the display's and is left alone in that scene for the
  rest of the session: a scene not yet judged is watched afresh, one already judged is not tried
  again (each change of scale re-rasterizes every `Text`), and a trial the player leaves for
  another scene is dropped without a verdict. Anything new that paints its own
  raster (a canvas texture, a render texture) reads `displayScale()` for how many texels a
  game pixel needs, and gives `repaintWhenSharper(object, repaint)` the way to paint it again,
  since the window can grow while the object stands (crystals, golems, guardians and the map do); `art/fxTextures.ts`'s soft particle textures are the one deliberate
  exception, having no edge to sharpen. None of the check scripts reaches a scale above 1
  (they run at the canvas's own size), so a change to this module is verified by hand: a
  capture at `?scale=2` and at `?scale=auto` on a larger viewport, and a resize and a lost
  context driven through a running battle.
- **Panel frames.** A panel lays out its content first and then calls
  `addPanelFrame(scene, x, y, w, h, color)` and puts the result at the back of its container. The
  frame has a panel's `width`/`height` like a rectangle, so whatever measures a panel by its
  largest piece finds it. Textures are kept by size, colour and display scale, shared by every
  user, and the last 16 unused ones are held, since most panels rebuild in place on every row
  picked. Nothing is repainted while a frame is up. The Canvas renderer shows it still.
  Painting a large frame the first time is the longest single step of opening a panel, so each
  strip draws only the strokes that reach it, and the canvas is one the browser keeps on the GPU
  (`addPaintedTexture`'s `onGpu`), whose upload is a copy within the GPU. Such a canvas can lose
  its pixels with the graphics context, so `waveFrame.ts` counts the contexts and every light on
  screen is painted again after a new one. A frame up to 64 px on its longer side is one quad per
  layer (`WHOLE_UP_TO`) and not strips.
- **Painted ahead.** What is dear to paint and is known to come is painted a little in every frame
  before it is needed, on the scene's UPDATE, so that no single frame carries it: the rival of a
  world during the walk toward it (`OverworldScene.bringBoss`, 2 ms a frame, and at once where the
  player already stands within 20 tiles of it; one that is ready only when it is in sight clears up
  gradually, `bossSight`), the form The Adapted takes next, from the cast of the attack on
  (`BattleScene.formAgainst`, `paintBossAhead`),
  the two fires of an answer while its question is read (`paintAnswerFiresAhead`), and the Lab's
  guardians while the title is up (`paintLabGuardiansAhead`, `art/guardians/figure.ts`'s
  `paintFiguresAhead`). Whoever needs one that is not finished paints the rest of it there. Two paintings
  that are due at the same time go one after the other and not side by side, since together they make each
  frame a long one: in an ultraquantum fight the player's whirl, then the light of the attacks, then in the last fight the
  figures of its later stages (`LastFight.paintAhead`), and in the last Lab the film of the
  state (`paintCrowd`), then the ten, whose reading has a frame of its own (`aiGuardianAhead`). A step
  on a canvas ends with a read of one pixel of it: the browser only notes drawing down until
  somebody looks, and the last step would do the work of all of them. A canvas is not drawn onto
  itself, since it is copied whole for each such draw.
- **The arena made ready.** Most of the frame that a fight begins in is its land, so it is worked out while the
  panel before the fight is read. `OverworldScene.readyFight` calls `readyArena` (`scenes/battle/arenaLand.ts`)
  for a wild, a rival and a mirage of the road, and it goes on during the change of scene. It makes
  data only and no object or texture: the clearing, the plan and the heights (`groundSteps`), then the rows of
  land, the far country and the network of World 10 (`terrain/paint.ts`'s `landAhead`). What takes long there is a generator that rests after each of
  its steps (`art/steps.ts`): `contourSteps`, `planSteps` and `reliefSteps`, with `allOf` for whoever wants
  all of it at once. In every frame it takes `sliceOf(scene)` milliseconds, a share of the frame. The world behind the
  panel is drawn all the while, with the same module state, so each slice brings the size of the map
  and the heights of the arena and puts back those of the world (`keepRelief`), and the land that is built ahead
  has a `LandWriter` of its own (`rowsAhead`, `farGroundAhead`). `addArenaLand` takes the ground only for the same place on the
  same map (`samePlace`), and builds whatever is missing. A panel that closes without a fight drops it.
  Both ways use one `viewOf`, so the picture is the same.
- **Changing scene.** Gameplay code calls `changeScene(scene, key, data?, cover?, left?)` and never
  `scene.start` directly; the overworld goes through `leaveTo`, and through `fight` for a battle. `left` says
  where the two fighters are on the screen that is left, and `covered` in it runs once nothing of that
  screen is seen any more. Whatever has to go from it, such as the panel that was answered, goes there and not before.
  `move` in it is what moves on that screen all the while, such as the walk over the path through the sea.
  `met` is the wild that one has walked onto: `standAside` brings it beside the player as the panel opens, and
  `letMetGo` lets it fade when the panel closes without a fight. `riseFrom` is the way back, begun in `create()`
  after a fight: in every frame it sets `pose`, and `update` draws the road from there (`inView`), so a frame of it
  costs what a step costs. `camPos` stays the player's own all the while.
  The cover lifts on the next scene's CREATE event, so a scene started any other way (a check
  script's jump) simply appears. `changeScene` switches the leaving scene's input off, and gives
  the keyboard back on SHUTDOWN: Phaser resets the pointer when a scene starts again but not
  `input.keyboard.enabled`.
- **A motif between the road and a fight** (`ui/motifs/motif.ts`). `motifOf` gives its name from the road and whether
  it is a golem, and `changeScene` with the cover `'facets'` to `'Battle'` lets it close over the screen as it is, builds
  the fight under it, and opens it there. While it closes the screen behind it stands still. `takeFrame`
  (`ui/framePicture.ts`) copies the last frame on the graphics card into one picture, and only that picture and the motif are
  drawn (`showOnly`). Nothing is worked out behind it either (`isResting`, which `OverworldScene.update` asks), so that the
  motif has the frame for itself. A motif gets one number in a frame, how far it is, and its quad lies on the
  corners of the frame itself, so no zoom and no shake of a camera shows a border. What is dear in it is a picture of the
  lattice, which is painted in steps before the fight: by `readyArena` while the panel is read, and by `paintMotifAhead`
  where no panel comes before. Whoever needs it takes the next step of the same work (`painting` in `motif.ts`), so a press
  before it is ready finishes what the panel began, and none is painted twice. Its key has the lattice in it, so a picture is never
  painted over one that is shown, and it is let go when the motif has opened. Without its program, which cannot be made while the
  graphics context is lost, a fight has the facets (`canShow`). The picture is without colour (how light a stone is, the light on it, its share of the
  second colour), and the program colours it with the two colours and the light of the world (`tones`). The lattice of
  the next one is drawn when a motif opens (`drawnAfter`, with `crypto` as its source, so that a fixed seed of
  `Math.random` gives the same maps and fights), and only that one is painted. A new net goes into `LATTICES` and into
  `netOf` of `ui/motifs/tiling.ts`. In the Ultraworlds and for the golems the picture is one cell of the lattice, and
  `net` gives the numbers that take a point into its cells. The way it opens counts at most 50 ms for a frame, so the long
  first frame of a fight does not swallow it. The Canvas renderer has no such programs and has the facets.
  `holdMs` is how long a motif stays closed over the built fight (`uHold`). In that time its middle goes from where the
  opponent was on the screen (`uFoeAt`, from `Fight.foeFrom` to `foeTo`) to where it stands in the fight, and that of the
  player's crystal too (`uOwnAt`). The lattice itself lies still, so the step does not show. The place on the screen is
  that of the child of the panel with the name `FOE_PICTURE`, so a new panel before a fight gives its picture that name. Without
  a panel it is the sprite on the road, and without either the place in the fight. The input of the fight is off until it
  is open, since nobody picks an attack that is not seen. What the closed motif covers is not drawn, after the first frames in
  which the card gets every picture of the fight. A program leaves with `vec4(0.0)` where its front has not come yet, before anything dear. `plates` lays what is drawn in each frame: the part of the
  frame that the front has come to (`MotifPipeline.stripe`), or the facets before a golem in one batch (`piece`), of which
  the program knows each from `outKind` and `outLight`. A motif of a last fight has no picture. It lays its sites and bonds through `net.ts`,
  from tables that are made once. `waits` is for such a long motif: the clock and the tweens of the fight stand until it opens, a press
  (`listenForPress`) hastens it, and with little motion it is `calm`, a still picture that `uSeen` fades. `more` gives the program further numbers that follow from the lattice. `each` gives it, once for each frame, what it would else work out
  for every point alike, such as the turn and the size of each sheet.
- **Two typefaces, carried by the game.** A text style names no font family, except where a
  label that would count as a heading is set as a sentence (a quiz answer) or the reverse.
  `ui/gameFont.ts`'s `installGameFont()` gives a bold label, or one on a button's plate,
  `DISPLAY_FONT_FAMILY`, whose line height equals the first face's so that a panel measured with
  one fits with the other. Every other `Text` created without a family gets
  `GAME_FONT_FAMILY`: the bundled face first, then the bundled symbols face (`WQM Symbols`, a
  DejaVu Sans Mono subset holding exactly the characters of the game's text the first face
  lacks: the sparkle glyphs and the star, `∝`, the superscript minus of an anion, the
  subscript and superscript letters, at a size whose advance equals the first face's), then
  `Courier` and `monospace`. The symbols face has a name of the game's own because
  `ui/mathtext.ts`'s formula stack asks for DejaVu Sans Mono by name and has to keep getting
  the machine's. `main.ts` awaits `loadGameFont()`
  before creating the game, because a `Text` made before its font is ready is measured and
  rasterized in the fallback and stays that way. The font files (regular, italic and bold of the first face, regular
  and bold of the symbols) are
  imported as assets, so the site build serves them beside the script and the single-file
  build inlines them. The face is drawn at `SIZE_ADJUST` of the size a style asks for (it is
  larger on the body than Courier), and a `Text` in it takes its ascent and descent from
  `ASCENT`/`DESCENT` times its size rather than from Phaser's `MeasureText`: the browser's
  measured bounding box differs by a pixel between systems, and in Chrome on one machine
  depending on whether the canvas has been resized, and every panel stacks by those numbers.
  A style that does name a family (`ui/mathtext.ts`'s math stack) is measured as Phaser
  measures it. A browser without `size-adjust`, or one that cannot load the face, runs the
  whole game in `Courier` with measured metrics. Keep it monospace: panels pad columns with
  spaces. Swapping the face means replacing the three files and the three constants, then
  re-checking panel fit at the three text sizes.
- **Text on whole pixels.** A Phaser `Text` is a canvas texture with a whole number of texels
  per game pixel, so drawn off the pixel grid every glyph is resampled across two columns or
  rows. The usual
  way a label lands there is being centred -- `setOrigin(0.5, ...)` puts the left edge of an
  odd-width label at `x.5` -- or sitting under an element of fractional height in a panel
  that stacks at `y += height`. `ui/crispText.ts`'s `installCrispText()`, called from
  `main.ts` beside `installCanvasRenderer()`, makes every `Text` draw on a whole pixel
  whatever its position: in WebGL the draw runs with the camera's `renderRoundPixels` set,
  which snaps the quad's top-left corner and keeps its size; in Canvas that flag snaps only
  the drawn translation, so a `Text`'s display origin is rounded to a whole number as well.
  It is render-only (a `Text` keeps its own `x`/`y`, so layout, tweens and hit areas are
  unchanged) and only at a whole-number camera zoom, as Phaser itself does, so under the
  battle's pulled-back arena camera the runs of one line do not jitter against each other.
  Phaser's own `roundPixels` game setting stays off: it snaps every sprite, and in the
  Canvas renderer it draws every image half a pixel wider. Shapes and `Graphics` are not
  snapped, so a panel still keeps its own plates and rules on the grid by laying out in
  whole pixels (see "Formulas in question text" below).

## Player form and moves

**Player form.** `PLAYER_MATERIAL` (Silicon) is only the *default* -- the player's actual
current crystal is `getPlayerMaterial(registry)` (`data/materials.ts`), which reads
registry/save key `playerForm` (a full `Material` or `null`). Every scene that draws/sizes/
types the player goes through this rather than `PLAYER_MATERIAL` directly: `BattleScene
.playerMaterial`, `OverworldScene.playerMaterial`, `HubScene`'s crystal. Two guardians write it,
both through the shared `OverworldScene.applyPlayerForm(material)` (sets `playerForm`, clamps
HP down to the current world's own cap if above it (`wildHpForWorld`, `data/balance.ts` --
HP is never intrinsic to the new form itself, see "Max HP" below), persists, redraws the
crystal -- never a full heal): Dresselhaus's `transmuteInto(name)` looks the target up by name via
`findFormByName`, which is `PLAYER_MATERIAL` or `findMaterialByName` across `WORLD_CRYSTALS` (never
`WORLD_RIVALS` -- rivals are gate encounters, not a form to transmute into). Majorana's
`becomeHybrid(material)` is called with an already-resolved `Material` object rather than a
name -- freshly built each time by `combineMaterials`, which additionally attaches
`hybridParents` for the fused-visual render; there's no memory of earlier fusions to pull a
past one back from, every visit to Majorana recomputes the reachable-hybrid list from scratch.
Anderson is a third guardian that touches player state but deliberately
*doesn't* go through `applyPlayerForm` at all -- `learnImpurityMove` only appends a move id to
`unlockedMoves` and `dopeInSelected` only writes the dopant, leaving `playerForm` untouched,
since the whole point of the impurity-doping mechanic is
borrowing a channel without becoming (or fusing into) anything. `dopeInSelected` does call
`scene.refreshPlayerCrystal()` (below), since the new impurity is visible on the player's own
crystal even though the form under it is unchanged. `dopeInSelected` is also the
one place a deliberate pick writes registry/save key `andersonDopant`
(`scenes/panels/anderson.ts`), replacing whatever was doped in before -- only one impurity at a
time (in Superposition Mode `applySuperpositionUnlocks` additionally seeds that key to a random
non-hybrid crystal while it's still unset); merely picking a host to
browse its moveset (`scene.andersonSelection`) doesn't touch it, so previewing a candidate and
backing out leaves the previous impurity's channel firing.

`andersonDopant` is also what the player *looks* like: `getPlayerDopantLook(registry)`
(`data/materials.ts`) resolves it to a `DopantLook` (the doped compound's `color`/`variant`, or
`undefined` when nothing is doped in), and every place that draws the player's own crystal
passes it into `makeCrystal`'s `opts.dopant` -- `OverworldScene`'s player sprite (both the
initial build and `refreshPlayerCrystal`), `BattleScene`'s player crystal and its turn-preview
icons (`battle/hud.ts`'s `drawTurnPreview`, whose `playerDopant` argument reaches only the
player's own icons), `HubScene`'s Lab crystal (both the initial build and its own
`refreshPlayerCrystal`), `franklin.ts`'s passive-halo crystal, and `listDetail.ts`'s self-buff move stage
(which reads the registry itself, since the crystal there is always the player's). A crystal
that is *not* the player's never passes it: a wild, a rival, a Materialdex entry and Majorana's
fusion parents all draw the species, and doping is something that happened to the player.
Anderson's own detail pane is the one place that draws a dopant the player isn't carrying yet
-- `renderDetailCrystalHeader`'s `opts.drawAs`/`opts.dopant` render the player's crystal
carrying the browsed impurity while the name below still identifies the impurity, so the
picture is what committing would make of them.

`refreshPlayerCrystal()` is a `GuardianPanelHost` member both hosts implement: it destroys and
rebuilds the one persistent player crystal that scene owns (`OverworldScene`'s overworld avatar,
`HubScene`'s floating Lab preview) from the *current* `playerForm` and `andersonDopant`. Both
sprites are built once in `create()`, so any panel that changes how the player looks while
standing in the scene has to call it or the change won't show until the scene is rebuilt.
`applyPlayerForm` calls it on both hosts; Anderson's dope calls it directly, being the one
change to the player's look that isn't a change of form. Everywhere else that draws the player
(`BattleScene`, `franklin.ts`, `listDetail.ts`) builds its crystal per scene-create or per
panel-render and so picks the registry up on its own.

**Move availability is an intersection, not a flat list.** `unlockedMoves` (registry/save) is
a global "moves learned," unaffected by transmuting. What's actually offered in the battle
menu or Noether's shop is `getBattleMoves(registry)`/an inline `compatibleMoves(...)` filter --
learned ∩ `compatibleMoves(currentForm)`, where `compatibleMoves` derives from
`MOVE_COMPATIBILITY: Record<MaterialType, MoveClass[]>` (`data/materials.ts`). `getBattleMoves`
additionally unions in `compatibleMoves(dopant)` when `andersonDopant` is set, so a move
Anderson taught from a doped-in impurity is usable for as long as that impurity stays doped in,
even if the player's own current form can't otherwise host it. Phonon Beam (`phonon`) is the
one class every type allows, so it's always available regardless of form. Every move maps to a
real quasiparticle; there is no abstract "disorder" move or class.

## Stats and battle resolution

**Player-facing stat names vs. internal field names.** The two are independent, and the pairing is:

| internal `Stats` field | player-facing name | role |
| --- | --- | --- |
| `quantumness` | **Energy** | how hard a hit lands (`energyFactor()`) |
| `velocity` | **Momentum** | turn order and hits per round |
| `correlation` | **Lifetime** | defense / damage reduction |

`data/balance.ts`'s `STAT_LABELS` (`Record<keyof Stats, string>`) is the single source of truth for
the right-hand column: every place the player reads a stat name -- Noether's Stats section
(`scenes/panels/noether.ts`'s `renderShopStats`) and the Lab's Stats station
(`scenes/panels/hubStations.ts`'s `showStatsPanel`) -- takes its wording from there rather than
spelling it out, so a wording change is a one-line edit. Prose that names a stat mid-sentence
(`data/tutorial.ts`'s battle-basics page, `README.md`) writes the display name literally, since a
template substitution there would read worse than it reads now. The internal field names are
identifiers only: they name the `Stats` interface's fields, the persisted `playerStats` save keys,
and the balance-formula parameters (`energyFactor(attackerQuantumness)`,
`lifetimeFactor(defenderCorrelation)`, `CORRELATION_COST_MULTIPLIER`).

Migrating the internals to match the display names is a possible future change. It would touch the
`Stats` interface (`data/types.ts`), every field access across `data/balance.ts`,
`scenes/BattleScene.ts`, `scenes/OverworldScene.ts` and the two panels above, the formula parameter
and constant names listed above, `game/scripts/balance-sim.mjs`/`component-check.mjs` (both build
`Stats` objects by field name), and the `playerStats` save key, whose stored object literally
carries `{ quantumness, velocity, correlation }` (`data/save.ts`'s `defaultSave`/
`persistFromRegistry`) -- so it needs a save migration mapping old keys to new, not just a rename,
if existing saves are to survive it.

**Stats** (`data/types.ts`'s `Stats`, `data/materials.ts`/`data/balance.ts`): `quantumness`/
`velocity`/`correlation`, base `1` each (`BASE_STAT`/`DEFAULT_STATS`), capped at `100`
(`MAX_STAT`) -- Noether's shop (`scenes/panels/noether.ts`'s `renderShopStats`) refuses to sell
a stat past that, showing it as maxed instead. Player stats live in registry/save key `playerStats`, grown
via that same shop (cost `statUpgradeCost(current, stat)` per +1 point, the same rate for all
three -- `CORRELATION_COST_MULTIPLIER` is `1`, kept as its own named constant in case a future
formula change reopens the gap that once justified pricing `correlation` steeper). Opponent stats
are never stored per-material -- in Story Mode, `enemyStatsForWorld(world, difficultyMultiplier)`
(`data/balance.ts`) computes them fresh at battle start (`BattleScene.create`), scaling by a
two-phase curve, gentle through worlds 1-3 and steeper from world 4 on
(`EARLY_GROWTH_PER_STEP`/`LATE_GROWTH_PER_STEP`, see that function's own comment for the exact
rates and the reasoning behind the two phases); in Superposition Mode (every player stat already
pinned to `MAX_STAT`, so there's no per-world climb left to track on the opponent's side either),
`superpositionEnemyStats(difficultyMultiplier)` returns one flat baseline
(`SUPERPOSITION_BASE_ENEMY_STAT`) shared by every world instead, stopping at `MAX_STAT`. Both
apply one multiplier on top, the active difficulty tier's (`DIFFICULTY_MULTIPLIERS`, read live
off registry `difficultyTier`, the Lab's Settings station) times the epoch's
(`epochStatMultiplier(epoch)`, registry `epoch` read through `clampEpoch` into
`BattleScene.epoch` -- see "Epochs" under "Rival/boss fights"). Left fractional (never rounded) here -- an opponent's stats are never
shown to the player as a number, only felt through hit chance/damage/turn order -- and
`BattleScene.create` keeps them fractional too, for an ordinary wild, whose
`rollEncounterFactor()` roll (+/-15%) scales the baseline first and stops at `MAX_STAT`, as for a
rival, whose are used exactly as returned. The player's own
`playerStats` never come off this curve at all: Story Mode grows them a whole point at a time
through Noether's shop, and `applySuperpositionUnlocks` pins each of them to `MAX_STAT` outright.

**Max HP** (`data/balance.ts`) is never intrinsic to a `Material` either (no `maxHp` field at
all -- see "Data model" above) -- both sides' current-battle max HP are resolved fresh in
`BattleScene.create` and held in two scene fields, `playerMaxHp`/`opponentMaxHp`, read by
every other HP-related spot in the file (`updateBars`, `applyDamage`, the
registry reset in `endBattle`) instead of any `Material.maxHp`. `wildHpForWorld(world)` is a
gentle linear base (23 at World 1 to 43 at World 10) shared by every ordinary wild
in that world and by the player's own current max HP (no roll for the player, or for a
rival -- see below); an ordinary wild's own battle HP additionally gets one
`rollEncounterFactor()` roll (+/-15%, `data/balance.ts`, same range `resolveHitDamage`'s own
damage variance uses) applied to it *and* that same battle's `enemyStats` together (one
shared roll, not four independent ones) -- `this.isRival ? 1 : rollEncounterFactor()` in
`create()`. Only the HP that roll produces is rounded, staying the whole number
`wildHpForWorld` already returns; the rolled stats stop at `MAX_STAT` and stay fractional, since rounding them at
World 1-3's small values would quantise both the roll and the difficulty tier away. A rival instead uses `rivalHpForWorld(world)` (steeper, no roll; World 10's finale draws each
stage's bar from `finaleStageHp`, which hands its second stage the player's own `wildHpForWorld`) and plain
`enemyStatsForWorld(world)` -- a rival is a fixed, repeatable challenge, not a specimen with
sample-to-sample variance. `OverworldScene.applyPlayerForm`/`HubScene.applyPlayerForm`
(transmuting/fusing into a new form) clamp the player's saved HP down to
`wildHpForWorld` if above it, rather than to anything about the new form
itself -- against the current world in `OverworldScene`, against the world the Lab's door is
pointing at (`doorTarget()`) in `HubScene`. `OverworldScene.levelHpToWorld()`, run from
`create()` in both modes, then sets HP to `wildHpForWorld(this.world)` on arrival, so the clamp
only governs the stretch between a transmutation and the trip out.

`BattleScene.resolveHit` is the single damage-resolution function both sides' attacks go
through: outgoing damage multiplied by the attacker's `quantumness` lever (`energyFactor`),
divided by the defender's `correlation` lever (`lifetimeFactor`, the same concave curve and the
same 10x ceiling -- see "Stats" above), a flat `BASE_CRIT_CHANCE` (20%) crit roll worth
`CRIT_DAMAGE_MULTIPLIER` (1.5x), doubled for an attacker holding Franklin's Satellite Reflection
(`critChanceMult`/`ANYON_ECHO_CRIT_MULTIPLIER`), and a `2x` "quasiparticle mismatch"
multiplier from
`data/materials.ts`'s `canHost(defenderType, move.class)` -- a defender whose own
`MOVE_COMPATIBILITY` list doesn't include the attacking move's class takes it at double force.
The stat-lever/crit/mismatch/final-product arithmetic itself lives in `data/
balance.ts`'s `resolveHitDamage` (Phaser-free, so `game/scripts/balance-sim.mjs` can run the
same math outside the browser) -- `resolveHit` assembles that hit's own per-term multipliers
(mismatch bool + which multiplier applies, quiz/Analytic/Ultimate bonus, Kondo/Franklin
defensive terms, the attacker's Anomalous Cloud pull as `luck`) and calls into it rather than
computing the product inline.
This is the only type-interaction term in the damage formula (DESIGN.md §3/§4) -- there is no
separate type-chart multiplier. Which move the opponent swings is decided one level up, in
`opponentAction()` (re-rolled per opponent slot, returning an `OpponentAction`: the move id, its
`bonusMultiplier`, and for a quiz-gated move the class it `carrying` and the `name` that gives
it): it draws from
`this.wild.moves`, filtered to the `phonon`-class entries when `this.world === 1` *and* every
`playerStats` value is below `PHONON_ONLY_STAT_CEILING` (`data/balance.ts`, 5) -- wilds and
rival alike, so the opening world can never land the mismatch bonus on a player who hasn't
started building yet (DESIGN.md §4) -- with a fallback to the unfiltered moveset if that
filter ever came up empty. The move's own `power` feeding that formula is `move.power`
verbatim for the defender's side, but for the *attacker's* side only when `isPlayer` is false --
when `isPlayer` is true it reads `effectiveMovePower(registry, moveId)` instead (Feynman's
move-leveling, §5, `data/materials.ts`), so a leveled move's power bump is the player's own
save state and never leaks onto a wild's own copy of the same move id. The quasiparticle class
the mismatch and screening checks read (`effectiveClass`) is gated the same way: `getTunedMoveClass`
on the player's side, the move's own static `class` on the opponent's -- Landau's/Skłodowska-Curie's
tuning is the player's save state, and `getTunedMoveClass` judges hostability against the
player's form, which has nothing to say about a move the opponent throws. Every rendering of a
move's name in `BattleScene` (move buttons, the battle log) goes through
`moveDisplayName(registry, moveId)` on the player's own side for the same isPlayer-gated
reason, and through the move's own static `MOVES[id].name` on the opponent's, since neither
Feynman's level prefix nor Landau's class tuning is ever an opponent's state -- see
`moveButtonContent`/`resolveHit`'s `applyResult`/`resolveSelfBuff`. `resolveHit` also takes a
`bonusMultiplier` param (default `1`,
a no-op) -- `playerAttack` forwards one of Landau's Analytic moves' answer-gated 2x/0.5x, or
one of Skłodowska-Curie's Ultimate moves' all-or-nothing 1x/0x, through to the one `resolveHit`
call for that specific move id; the opponent's hit(s) in the same round are never affected. The
question(s) are always answered *before* `resolveHit` runs (`BattleScene.showAnalyticQuestion`/
`showUltimateQuestions`, called from the move button's own click handler, not from inside
`playerAttack`/`resolveHit`) -- keeping `resolveHit` itself synchronous rather than teaching it
to await something was a deliberate call. Its *tail* is not inline, though: every move hands its
damage-application/log and its win-lose-check/turn-release to `playAttackEffect`'s
`onImpact`/`onComplete` callbacks, so a hit resolves when it lands rather than when it is cast --
see "A hit resolves on its landing" below.

**Turn order and multi-attack (`BattleScene.playerAttack`, `BattleScene.currentHitOrder`).**
`velocity` (each side's own raw effective value) decides both who
swings first each round and how many times the faster side swings: `currentHitOrder()` returns
`{ fasterIsPlayer, fasterHits }`, where `ratio` is the faster side's effective `velocity` divided
by the slower side's, and `fasterHits` is `Phaser.Math.Clamp(Math.floor(ratio), 1, MAX_MULTI_HIT)`
(`data/balance.ts`, `5`) -- the slower side always gets exactly one hit. A tie keeps the player going first, one hit each, same
as the ratio-1 case. Both `playerAttack` (which resolves the round's actual hits) and
`drawTurnPreview` (the "Turns" widget, STYLE.md's "Turn-order preview") call this same helper
so their two views of "who's faster this round" can't drift apart. A round is held as
`roundSlots: boolean[]` (one entry per hit, `true` for a slot the player acts on) plus
`roundSlot`, the index about to resolve; `beginRound()` lays the array out (the faster side's
entries first, then the slower side's single one) and records `playerLastSlot`/`enemyLastSlot`
off it. Every one of those fields is battle-ephemeral and reset in `create()`, `pendingPlayerMove`
and `buffCastThisRound` included, since Phaser reuses the Scene instance across `scene.start()`.

`runNextSlot()` walks the array one slot at a time, chained through
`time.delayedCall(TURN_GAP_MS, ...)`, the same gap every hit uses. An opponent slot resolves on
its own (`opponentAction()`, its own method, rolled fresh per slot, handed to `resolveHit` whole
as `opponentTuning`). A player slot resolves
`pendingPlayerMove` -- the `{ moveId, bonusMultiplier }` a move-menu click committed -- and when
there is none, releases `turnLock` and returns, which puts the menu back in the player's hands
for that slot's own pick. So the menu is live exactly when the next slot is the player's, and a
player swinging `fasterHits` times picks that many times. `playerAttack(moveId, bonusMultiplier)`
is the other half: it takes the lock, calls `beginRound()` if the previous round is spent, parks
the pick in `pendingPlayerMove` and re-enters `runNextSlot()`. Laying the round out on that first
pick rather than eagerly is what keeps a faster opponent's swings a response to a move the player
has already committed. Because `resolveHit`'s own `checkEndOrContinue` only calls its `onDone`
callback when neither side's HP has hit 0 (it goes to `endBattle` otherwise),
`runNextSlot` needs no extra KO check -- a KO partway through a round simply never reaches the
remaining slots, and never releases `turnLock` again. `update()` dims the menu's buttons and
arrows to `MENU_LOCKED_ALPHA` whenever `turnLock` is held, read every frame, so code that takes or
releases the lock or redraws the menu under it has nothing to do for that. `clearView()`, also on every frame,
fades the menu while `menuAway` holds (set by `resolveHit`, gone with the lock) and the HUD camera while `hudAway` holds
(set by `pullBack` and before `playAttack`, gone with the hit).

Nothing is exempt from this: `ANALYTIC_MOVE_IDS`/`ULTIMATE_MOVE_IDS` moves occupy one slot like
any other pick, and since their quiz panels hang off `addMoveButton`'s click handler rather than
off the round, each slot one is picked for asks its own question (or, for an Ultimate, its own
three) before `playerAttack` is reached with the resulting `bonusMultiplier`.

**Self-buffs (Kondo's five moves).** `this.playerStatus`/`this.opponentStatus`
(`ActiveStatus | null`, `{ kind: KondoCloud; turnsLeft: number }`, where `KondoCloud` is
`data/materials.ts`'s `ScreeningChannel` (`'spin' | 'charge' | 'symmetry'`) plus `'restoring' |
'anomalous'`, `isScreeningChannel` telling the two apart) are battle-only fields, explicitly reset to `null` in `create()` (Phaser reuses the same Scene
instance across `scene.start()` calls, so a field initializer alone doesn't reset them between
battles -- same gotcha `OverworldScene`'s own dialogue-state fields already call out). A Kondo
move (`KONDO_MOVE_IDS`) is never an attack -- `resolveHit` checks for one first thing and routes
it to `resolveSelfBuff(isPlayer, move, onDone)` instead, which never touches
`canHost`/`dmg`/`applyDamage` at all, raising the cloud on the *caster's own* side
(`isPlayer`, not `defenderIsPlayer`). Per-side lookups feed each cloud's actual effect into
the existing damage formula rather than adding a parallel path:
`screeningMultiplier(defenderIsPlayer, effectiveClass)` returns `1 - screenReduction` when
the defender holds a screening cloud that screens the incoming hit's effective quasiparticle
class (`isScreeningChannel(status.kind) && SCREENING_CHANNELS[moveClass].includes(status.kind)`)
and a flat `1` otherwise -- so which
attack is coming decides whether the buff does anything at all, and the class read is the
*effective* one (`getTunedMoveClass`, already resolved a few lines above for the mismatch
check), meaning a tuned Analytic/Ultimate move is screened as the quasiparticle the player
assigned it. `anomalousPullFor(isPlayer)` is the Anomalous Cloud's term: `data/balance.ts`'s
`anomalousPull` for that side's level while it holds one, `0` otherwise. `resolveHit` passes
the attacker's as `resolveHitDamage`'s `luck` (which runs both the crit chance and the
variance roll through `pullToward`, without adding an RNG draw) and runs the defender's
through the inline Full Reflection roll, `pullToward(FULL_REFLECTION_CHANCE, 1, ...)`.
`cloudLevel(isPlayer, cloud)` is where Feynman's own move-leveling (§5, World 7) lands for
every cloud: it reads the *caster's own* level of the buff move that raises that cloud
(`KONDO_MOVE_BY_CLOUD[cloud]`), gated on `isPlayer` the same isPlayer-only way
`effectiveMovePower` is, since no wild ever casts a Kondo move. `screenReduction(isPlayer,
channel)` indexes the flat `SCREEN_REDUCTION_BY_LEVEL` table with it (50% / 62% / 68% / 75%)
-- a table rather than a `MOVE_LEVEL_MULTIPLIERS` product, since a half scaled by the 3x top
tier would pass 1 outright; `restore(isPlayer)` scales Restoring Cloud's heal by it
(`restoringHealFraction`), caps it at that side's max HP, writes the player's HP through the
same registry write `applyDamage` uses, and returns the log clause
(`restoreClause`, empty when nothing was mended). Raising a cloud and spending a turn of one are
two separate functions, since a cast can land on any slot while a tick may only happen once a
round. `castBuff(move, isPlayer)` runs unconditionally from `resolveSelfBuff`: it reads
`KONDO_CLOUD_BY_MOVE` (`Record<moveId, KondoCloud>`, the inverse of `KONDO_MOVE_BY_CLOUD`, a
fixed lookup -- no randomness), replaces the caster's cloud outright via `setStatus` (one
cloud per side, never stacked), sets that side's `buffCastThisRound` flag, and for a Restoring
Cloud mends the caster on the cast itself. `tickBuff(isPlayer)` runs from
`resolveHit`'s `applyResult` under the `tickStatus` param (default `true`), which `runNextSlot`
passes as `true` only on `playerLastSlot`/`enemyLastSlot` -- that side's last slot of the round.
It returns immediately if that side's `buffCastThisRound` flag is up, and otherwise mends a
Restoring Cloud's caster, then takes one off `turnsLeft`, clearing the cloud once it reaches 0.
The two guards are what make a cloud last
exactly `STATUS_DURATION` rounds past the one it was raised in: ticking on a side's last slot
rather than its first lets a cloud on its final turn keep screening through every one of that
side's earlier slots, and the cast flag stops the same round that raised it from also spending
it. A cloud that came between the swings, raised by Kondo's mirage through `raiseCloud`, is
marked `byRound` and spent by `runNextSlot` as each round ends instead. Both return a log-line clause (`raiseClause`/`expireClause` over `STATUS_INFO[kind]`'s `raised`/`expired`, plus
`restoreClause` for a heal) appended to that
hit's own message, the same "stack a clause onto the existing line" pattern
`mismatchText`/`critText` already use. `setStatus` also calls `renderStatusLabel`, which updates a small
always-present-but-usually-empty `Text` pill (`playerStatusLabel`/`opponentStatusLabel`,
positioned just under each side's HP bar -- for a rival, at the left under its boss banner) to
`"<Label> (<turnsLeft>)"` or clears it to `''` when
there's no active cloud, and `syncScreeningAura(isPlayer)`, which keeps that side's persistent
aura (`art/screeningAuras.ts`, `playerScreeningAura`/`opponentScreeningAura`) in step with its
status: the old aura (if any) fades out and is reclaimed (`removeScreeningAura`, tweens
included), and the current cloud's fades in mounted inside that side's crystal container
(`addScreeningAura`), sized off hud.ts's measured `*_HEAD_RISE`/`BOSS_FOOT_DROP` offsets --
a rival's is centered on its body's measured midpoint and spans head to feet, since its anchor
is a ground reference. Because `setStatus` is the single mutation path for apply/replace/expire, the aura
can never outlive its buff; the two aura fields are battle-ephemeral like the statuses
themselves and reset (dropped, not destroyed -- scene teardown already reclaimed the objects)
in `create()`, and `transmuteAdapted` drops the opponent's aura reference before destroying
the old boss crystal (the crystal's own `destroy(true)` reclaims the mounted aura) and
re-syncs after the rebuild.

**Passives (Franklin's abilities and the built-in Hybrid Aura).** `this.playerActivePassives`/
`this.opponentActivePassives` (`Set<string>` of `data/passives.ts` ids) are seeded once in
`create()` and held for the whole battle: each side's built-in passives first
(`builtInPassiveIds` off the material itself -- `playerMaterial` for the player, `this.wild`
for the opponent, so a World 10 wild hybrid carries Hybrid Aura and the Adapted, named as the
rival and never as a hybrid, never does, whatever it later reshapes into), then, for the
player only, Franklin's from registry/save `activePassivesByOwner` (through
`allActivePassiveIds`, keyed by `PassiveOwner`; up to `PASSIVE_MAX_SLOTS` per owner). Unlike
Kondo's self-buffs above, a passive has no `turnsLeft`/tick-down machinery at all, it's just
on or off for the battle. No plate names them, and
`art/passiveHalos.ts` shows the player's own on the ground.
`activePassives(isPlayer)` is the
generic per-side lookup every hook below reads, symmetrically off either side (same reasoning
`screeningMultiplier` already follows) -- an opponent's set only ever holds built-in ids, a
Franklin passive being the player's alone. **Hybrid Aura** (`hybridAura`, the one built-in)
is two `resolveHitDamage` terms: `hybridAuraAttackMult` (`HYBRID_AURA_ATTACK_MULT`, keyed off
the attacker) and `hybridAuraGuardMult` (`HYBRID_AURA_DAMAGE_MULT`, keyed off the defender),
so a hybrid hitting a hybrid resolves both; it draws no ground halo (`create()`
filters its halos to `id in PASSIVES`), the hybrid's own additive glow being the aura. All five of
Franklin's own hook directly into `resolveHit`, identified by id (`data/passives.ts`'s
`fractionalGuard`/`anyonEcho`/`edgeCurrent` -- ids kept as originally minted from an earlier
retheme, see "Guardians" below -- plus `lastScattering`/`fullReflection`): **Amorphous Halo**
(`edgeCurrent`) softens the mismatch
multiplier (`mismatchMult`, 2x → `EDGE_CURRENT_MISMATCH_MULT` 1.5x) when the *defender* has it
active; **Diffraction Shadow** (`fractionalGuard`) adds a `fractionalGuardMult` (0.85) term to
the `dmg` formula, also keyed off the defender; **Satellite Reflection** (`anyonEcho`) fires
after the primary hit's damage already landed, sharing a small helper with the ordinary
damage-application code path -- `applyDamage(toPlayer, amount, floor?)` (mirrors the
player's HP into the registry, and calls `updateBars()`; nothing is persisted per hit, since
`endBattle` heals and persists, and every world entry sets HP to that world's own cap) -- re-called for a bonus `Math.round(dmg * ANYON_ECHO_FRACTION)` tick against
the same defender when the attacker's own crit lands with it active -- and it doubles that
attacker's own crit rate (`critChanceMult`) on top, which is the one thing in the game that
moves `BASE_CRIT_CHANCE` at all. **Full Reflection** (`fullReflection`) is rolled in
`resolveHit` before the animation starts (`reflected`: `Math.random() < FULL_REFLECTION_CHANCE`
when the defender has it, never on a whiff) so the impact beat already
knows where it lands: the same `dmg` goes to the attacker instead (`hitPlayer`), the defender
takes nothing, no echo fires, `impactPunch` lands on the attacker's crystal and `reflectFlash`
(a short additive pale-lavender ring bursting off the reflecting crystal) plays at the
defender's. **Last Scattering** (`lastScattering`) is `damageFloor(toPlayer)`:
`LAST_SCATTERING_MIN_HP` when the side about to take this attack has it active and is above
that, 0 otherwise -- read once per `applyResult` and passed as `applyDamage`'s `floor` for
both the hit and its echo tick, so the two count as one attack; `applyDamage` returns whether
the floor actually held, which feeds the line's own log clause. Log clauses stack onto the
hit's line in a fixed order (an Analytic move's strength, mismatch, crit, buff, echo, held), the same "stack a clause onto
the existing line" pattern throughout; a reflected hit gets its own line (`It goes straight
back for N!`) carrying only the buff and held clauses. An attacker KO'd by
its own reflected swing goes through the ordinary `checkEndOrContinue`, which checks both
sides regardless of whose swing it was (the finale's stage-falling path included).

**A hit resolves on its landing, never on its cast.** `resolveHit`'s tail hands both halves of a
move's result to `playAttackEffect`'s callbacks (`art/attackEffects.ts`, which takes an optional
`onComplete?: () => void` alongside its `onImpact?: () => void`) rather than running them inline:
`applyResult()` (damage/log/passive hooks) and `checkEndOrContinue()` (win-lose check +
`onDone()`/turn-release) both fire from `onImpact` for an ordinary move, at the last repeat's own
landing. `resolveSelfBuff` releases the turn the same way, from its ring's own `onImpact`, so a
leveled Kondo buff's squash on the caster has finished before the opponent's hit can land on that
same crystal (`flashHit` also tweens from an explicit scale of `1`, so two squashes that do
overlap still settle back to rest). Anything else desyncs what the screen shows from what the state says -- HP dropping, the
opponent's counter-swing scheduled, and `endBattle`'s summary panel opening while the player's own
silhouette is still crossing the field. `TURN_GAP_MS` (`300`) is therefore measured from the
landing, not from the cast, and is sized for what is still playing then (the 260ms impact
shockwave and a beat to read the log line) rather than for a whole windup/travel/impact beat.
The Adapted's reshape keeps its own longer `TRANSMUTE_HOLD_MS` (`850`), sized for reading the
new form rather than for an attack animation, and the hit that empties a bar holds for
`KO_HOLD_MS` (`900`, `turnLock` still taken) before `checkEndOrContinue` calls `endBattle` or
`advanceFinaleStage`, both of which cover or replace its log line. An Ultimate skips that hold,
since its aftermath has already shown the line.

An `ULTIMATE_MOVE_ID` splits the two: `applyResult()` on `onImpact` (the sequence's own impact
beat, not five seconds early) and `checkEndOrContinue()` on `onComplete`, once the full
windup→charge→impact→aftermath sequence has finished -- its aftermath decay is part of the same
landing, where an ordinary shape's trailing 260ms shockwave is short enough to play under the
result. `turnLock` (set before the move fires, cleared in `onDone`) blocks all input for however
long it stays `true`, so no separate locking logic is needed for either window. A whiff (`bonusMultiplier === 0`, only reachable for an Ultimate move --
`showUltimateQuestions`' any-wrong-answer path) still plays through `onImpact`/`onComplete` the
same way, just with `dmg` resolving to (near-)zero, the log line reading a distinct fizzle
message rather than the ordinary "used `<move>`! (N dmg)" line, and `onImpact` skipping
`impactPunch` -- the animation's whiff path disperses the summoned mass in mid-air instead of
striking, so the flash/shake that reads as a hit landing would contradict what is on screen.

**A leveled move fires its animation as several staggered, growing repeats instead of once**
(Feynman's move-leveling, §5, `data/materials.ts`'s `MoveLevel`/`getMoveLevel`) -- purely
presentational, since `resolveHit`'s own `power`/`dmg` already fold in the real
`MOVE_LEVEL_MULTIPLIERS` bump once, upstream of any of this. `resolveHit` computes `level =
isPlayer ? getMoveLevel(this.game.registry, moveId) : 0` (an opponent's copy of the same move id
never carries a level) and passes it as `playAttackEffect`'s last param on both its ordinary and
Ultimate call sites, and `resolveSelfBuff` does the same for Kondo's five self-buff moves (also
leveled by Feynman, `cloudLevel`). Inside `art/attackEffects.ts`,
`playOrdinaryRepeats`/`playUltimateRepeats` fire `LEVEL_TRIGGER_COUNTS[level]` (1/2/3/4) copies
of the single-hit beat, each `LEVEL_TRIGGER_SCALES` bigger than the last and staggered by a
shape-family-specific delay (see STYLE.md's "Attack effects" for the exact numbers) -- only the
LAST copy is wired to the real `onImpact`/`onComplete` a caller passed in; every earlier copy
gets a no-op for both. This is what keeps a leveled Ultimate's `checkEndOrContinue` (folded into
`onComplete` above) firing exactly once regardless of trigger count -- wiring it to every repeat
instead would release `turnLock` (and could call `endBattle`) more than once per move. The same
single-firing guarantee is what an ordinary move rests on too, and for the same reason: its
`applyResult()`/`checkEndOrContinue()` both hang off `onImpact` ("A hit resolves on its landing"
above), so a callback wired to every repeat would apply a leveled move's damage two to four
times over.

**Battle move menu is sectioned, paged one section (or one section-fragment) at a time.**
`BattleScene.moveSections(moveIds)` splits `getBattleMoves`'s result into up to four
sections (a module-level `MoveSection[]`, filtered to only the ones with at least one usable
move): **Attacks** (every move whose id isn't in `ANALYTIC_MOVE_IDS` or `ULTIMATE_MOVE_IDS`, and
whose `class` isn't `'screening'`), **Analytic** (Landau's two moves, identified by id rather
than by a shared class, `★` tag, own "right doubles it, wrong halves it" legend sub-line under its own header),
**Ultimate** (Skłodowska-Curie's two moves, `★★★` tag, own "all three right or no hit" legend
sub-line), **Clouds** (Kondo's currently-active self-buff move, at most one, own "on yourself, no
damage, 3 rounds" legend sub-line -- `moveButtonContent` special-cases `KONDO_MOVE_IDS` to skip
the mismatch check and `Pwr <n>` label entirely, showing "`<n>` rounds" instead).
`moveMenuPages(moveIds)`
further splits any section larger than `MOVE_MENU_MAX_ROWS` (3, one fewer on a handheld) into several
same-label pages (e.g. a `chernSuperconductor`-type form's full **Attacks** list -- the
broadest single main type's own `MOVE_COMPATIBILITY` list, 5 classes -- becomes "ATTACKS (1/2)"
then "ATTACKS (2/2)", 3 moves plus 2) rather than measuring available field space to decide how
many rows fit -- the cap is a plain constant, so every page's row budget stays close to
identical regardless of how many moves a section has in total.
`drawMoveMenu(moveIds)` builds a docked `Container` (field `moveMenu`, destroyed and rebuilt
from scratch on every call, not just once at battle start) at the field's bottom-right, but
renders only `moveMenuPages(moveIds)[movePageIndex]` -- one page, not every
section stacked. `moveButtonContent(moveId)` returns the shared `{ text, value, color }` content both
`addMoveButton(container, moveId, y, btnPx, padY)` (the per-move-button builder: click-handler,
interactivity) and `drawMoveMenu`'s own line-count safety check (below) read, so the two can't
drift on what a button actually says.

Paging: `switchMovePage(delta)` (fields `movePageIndex`/`currentMoveIds`) recomputes
`moveMenuPages`, wraps `movePageIndex` by `delta`, and calls `drawMoveMenu` again -- wired
to on-screen ◀/▶ `Text` buttons flanking the header (rendered only when
`moveMenuPages(...).length > 1`) and to `create()`'s `keydown-LEFT`/`keydown-RIGHT` listeners.
Guarded by `turnLock` (mid-swing) and `!this.moveMenu` (already destroyed by `endBattle`) so a
keypress can never act mid-resolution or resurrect the panel after the battle ends.

Sizing: `drawMoveMenu` runs its own header/pager/legend layout twice -- a throwaway
measurement pass (destroyed immediately) that exists only to learn the current page's real
content height, then the same layout again for the real, permanently-positioned elements --
because the panel is bottom-anchored (`menuTop = MENU_BOTTOM - height`, floored at
`MENU_MIN_TOP` -- derived from the boss golem's own measured painted feet, so it can never
grow up into the opponent's cluster) rather than
built down from a fixed top the way a top-anchored panel could measure and place in one pass.
The header `Text` (label + page indicator + optional legend) is capped well below the
text-size setting's own range (`headerScale = Math.min(scale, 1.15)`, base 15px label), and the
two legend lines, the section's under the header and the panel's own at its foot, are capped the
same way (`chromeScale = Math.min(scale, 1.35)`, base 10px) -- letting either scale all the way to the 2x 'Large' preset would eat
directly into the row budget. The pager arrows (`MENU_ARROW_PX`, base 20px at `headerScale`)
render larger than the header label, so the header's own row advances by
`Math.max(headerLabel.height, pagerRowH)`, not the label's height alone, or the taller arrows
would bleed into the first move row; each arrow's hit area is its glyph's frame grown by
`MENU_ARROW_HIT_PAD` on every side (a `Phaser.Geom.Rectangle` in the `Text`'s local space, which
Phaser measures from the object's top-left whatever its origin), so the click target is far
larger than the glyph without the row growing to hold it. Rows are sized to their content:
`drawMoveMenu` measures every label on the page with one never drawn `Text` (`measureOnly`) in the buttons' own
style (`moveButtonStyle`, shared with `addMoveButton`), adds the room above and below (`padY`), so measured heights are
rendered heights, at `desiredPx = MOVE_BUTTON_PX * scale`, and shrinks `btnPx` in whole-pixel
steps, uniformly across the page, until every label wraps to 2 lines or fewer *and* the rows as
measured (each button's own height, `MOVE_ROW_GAP` apart) fit the band the panel may occupy
(`MENU_MIN_TOP` down to `MENU_BOTTOM`, minus the chrome above) -- floored at 9px. Since a page
never holds more than `MOVE_MENU_MAX_ROWS` moves, the budget binds only on a page of long labels
at the largest preset; everything else renders at the setting's own size, and the panel is
exactly as tall as its rows plus chrome. `addMoveButton` takes each row's center y (origin
`(0.5, 0.5)`), and the rows stack from the header down with nothing between them but the gap.

A move whose id is one of `ANALYTIC_MOVE_IDS` still gets its `★` tag on the button itself (the
2x/0.5x legend text now lives under the Analytic section header instead, see above); its
button's `pointerdown` handler branches before `playerAttack` -- it opens
`BattleScene.showAnalyticQuestion` first (locking `turnLock` and hiding the move menu for the
duration) and only calls
`playerAttack(moveId, bonusMultiplier)` once answered, rather than calling `playerAttack`
directly the way every other move button does. A move in `ULTIMATE_MOVE_IDS` follows the same
shape but with `showUltimateQuestions` (up to 3 sequential questions, stopping at the first
wrong answer since the outcome is already decided) in place of `showAnalyticQuestion`, and
`playerAttack(moveId, allCorrect ? 1 : 0)` instead of a continuous multiplier.

**The arena is the place on the map where the fight started.** `OverworldScene.startBattle` -- the
single entry point to the Battle scene, rivals included -- passes a `place` (`BattleInitData.place`, an
`ArenaPlace`) built by `battlePlace()`: the grid as the terrain plan reads it (`TerrainSource`), the
tile the player stands on, the goal and the entrance row. `BattleScene.drawBackground` paints the
world's sky (`arenaPainting` with `paintSky`) and the stars, and `scenes/battle/arenaLand.ts`'s
`addArenaLand` draws everything between them and the crystals with the overworld's own renderer: the
next world's sky, the sky motifs, the far country with its landmarks, or the sea at the two shores with what stands in it, one `drawTerrain` with
a plan and heights of its own. So the arena needs no drawing per material: whatever a material, a liquid
or a relief looks like on the road, it looks like in the fight. The frame is the overworld's, enlarged
by `ARENA_SCALE` with its skyline at `ARENA_HORIZON_Y`. The land grows by `ArenaPlace.zoom` in that the eye
goes down (`relief.ts`'s `stoopFor`) and the camera nearer (`arenaCamera`), which is the same as a larger land under the same
eye: the horizon stays and everything is drawn at its new size. `clear` makes the road narrower by the factor (`narrow`) and widens it on a copy of the
grid into a clearing that holds the two crystals (`clearingAt`), and beside the pass the opponent
stands in it. `bare` marks the tiles where nothing may stand, and `heightsOf` levels the clearing. The heights are built for this one viewpoint (`reliefSteps`'s `eye`). Most of it is ready before the fight begins (see "The arena made ready" above). A battle started
without a `place` takes the middle of a map of its world (`somePlace(world, zoom)`). The arena differs from
the road in one colour: `FLOOR_PULL` takes the path a little toward the ground beside it, since a floor
much paler than its land is louder than the crystals and their plates. That is done on a copy of the
`Biome`, so retuning the arena never shifts the overworld's palette. All of this is drawn once and baked
into one image. Live above it are two drifting banks of air (`drawArenaHaze`), the overworld's
`addFrameShade`, and the soft shadow under each crystal. See STYLE.md's "Battle
backdrop" section for the visual rules.

**`create()` draws the entire backdrop before any combatant exists**, so display-list position
from `opponentCrystal` onward is the seam between "what is drawn behind" and "what has to read
against it". `scripts/greyscale-check.mjs` (DEVELOPMENT.md's "Checking arena legibility") uses
exactly that seam to capture a backdrop-only frame, which is what lets it measure gameplay
against its own background without importing any palette data. Keep new backdrop drawing
inside `drawBackground()` rather than after the combatants; the check asserts the seam still
holds on every run and reports a broken harness rather than silently measuring the wrong
thing, but the assertion is a tripwire, not a fix. The baked backdrop image (see "Painted-once
art is baked") takes the sky layer's slot, so it sits on the backdrop side of the seam along
with the hidden layers it was painted from.

**BattleScene also requests the world's battle track.** `create()` calls `music.play` with the
key `battle:<world>` -- each style has one battle score per world, and `audio/music.ts`'s `SCORES`
holds the Classic ones (`BATTLE_SCORE`/`BATTLE_SCORE_2`.../`BATTLE_SCORE_10`, world 1 hand-written, worlds 2-10
built by `makeBattleScore()`), the battle counterpart to `OverworldScene`'s existing
`overworld:<world>` lookup. `this.world` is set in `init()`, which Phaser always runs before
`create()`, so it's populated before this call.

## Rival/boss fights

**Rival fights render the boss look in battle too.** `BattleScene.create` picks `art/boss.ts`'s
`makeBossCrystal` over the plain `makeCrystal` when `this.isRival`, sized `BOSS_CRYSTAL_SIZE`
and positioned at `BOSS_OPPONENT_POS` (both module constants) instead of the wild encounter's
`OPPONENT_POS` -- the instance field `this.opponentPos` tracks whichever was actually used, and
`resolveHit`'s attack-effect `from`/`to` read that field, not the `OPPONENT_POS` constant
directly, so bolts/rings/bursts still travel to the crystal's real (possibly shifted) position.
A rival's anchor is a *ground* reference, not a body centre: the golem is built with
`footDrop: SHADOW_DROP`, so its feet and contact shadow land on the same `GROUND_DROP`-below-anchor
line the arena's painted floor shadow and every ground-anchored attack effect land on, and its art
rides `BOSS_GROUND_LIFT` higher inside its own container to get there (`BOSS_OPPONENT_POS` is set
so that puts the golem where the composition wants it). It is also the one combatant `create` does
*not* `bobCrystal`: a gem hovers, a golem stands (STYLE.md's "The contact rule").

**The goal tile belongs to that world's boss, not a guardian.** `OverworldScene.spawnBossSprite`
spawns `art/boss.ts`'s `makeBossCrystal` (a stone giant of many grains of one material, with
light in its grain boundaries, a contact shadow and ground glow at its feet, and rising motes of
heat) at `goalTile` for every built world's `getRival()` (via
`OverworldScene.getWorldRival()`, see below), for as long as that world's rival is undefeated,
once its pictures are painted (`bringBoss`, see "Painted ahead" above) --
purely a visual landmark via the same `WorldSprite` machinery, no click handler of its own. The
`WorldSprite.size` it pushes is `BOSS_CRYSTAL_SIZE * BOSS_SILHOUETTE_TOP` rather than the bare
size, since that field only ever drives the name label's own offset and the golem's head reaches
higher above its center than any other landmark's art does. `updateWorldSprites` draws every
sprite's name whole, held inside the frame while its sprite stands near the side of it, and hides
it once the centre of the sprite's tile has left (the tile, since the sprite itself drifts and
would blink its name at a player standing still); the golem, wide enough to be in view past that, keeps its
name for as long as it is drawn (`keepLabel`). Its `foot` is
`BOSS_CRYSTAL_SIZE * BOSS_FOOT`, the offset `makeBossCrystal` pooled its own contact shadow at.
It is spawned `still`, so it neither wanders nor bobs: a figure standing on its own feet cannot
be lifted off them by the machinery that makes a loose crystal glint and drift, and its idle life
comes from `makeBossCrystal`'s own feet-pivoted rig instead.
`BOSS_CRYSTAL_SIZE` is *derived*, not chosen: it is the size at which the golem's widest span
(`art/boss.ts`'s `BOSS_SILHOUETTE_HALF_WIDTH`) covers the pass throat's full walkable width
(`PASS_HALF_WIDTH * 2 + 1` tiles). Projection scale cancels out of that ratio -- golem and
aperture stand at the same depth -- so the one number holds at every distance the pass is
looked at from.

**Input, and the Controls section of `docs/playing.md`.** What the player can press or click is split by
device: walking is `OverworldScene`'s `createCursorKeys()` arrows plus the on-screen arrows
below, while choosing anything (a Lab station, a guardian, a panel button, a battle move) is a
`pointerdown`, which the keys send too ("The light of the keys" below). With nothing lit, `Space` takes whatever the current tile offers, and presses the
bright button of a panel that is only read and has no other (`ui/onlyButton.ts`'s
`spaceForOnlyButton`, which a tip, the lore, the release beat, a page of the rival's taunt, the lines
before a last fight, and in the edition a chapter, a note in a fight and the right order after an ordering
question call as they open). It counts what can be pressed at the
moment of the press, so a page with a choice on it leaves the key alone, and a panel that sells
something or still asks a question never calls it. A new panel of the first kind calls it too. `Enter` does the
same after an answer (`rightAnswer.ts`, and the right order with `{ enter: true }`), and on no other page that is
read, since after the last one the next Enter would leave the world. `Enter`
reaches the Lab while no panel is open (as does clicking the Lab hint in the world's bottom-right corner),
`Left`/`Right` page the battle move menu, and `F` fills the screen or leaves it again
(`ui/fullscreen.ts`'s `installFullscreenKey`, called from all four scenes' `create()`, so the
key works wherever the player is). Muting is a Settings row rather than a key, so that
it persists with the rest of a player's preferences; full screen is a key, a row and, on a phone
or a tablet, a button of the page beside the canvas (`installFullscreenButton`, once, `main.ts`),
since it is the one preference a browser will not let the game restore for itself.
Every one-shot key is bound through `ui/keys.ts`'s `onKeyPress(scene, key, action)`, which drops
the browser's own auto-repeat: Phaser drops it only for a key it holds a Key object for as
pressed, which is never the case for Enter and F, nor for a Space already down when the scene
started. It also drops an event it has taken before, since Phaser walks the whole queue of a frame
again at each new event of it, and any press with Ctrl, Cmd or Alt held, which is a shortcut of the
browser's own (Ctrl+F searches the page). All
of `OverworldScene`'s own ways out go through `leaveTo(scene, data)`, which lets the first one in
a frame win (`leaving`): `scene.start` is only queued, and a second change queued behind it would
leave two scenes running.

**The light of the keys** (`ui/keyLight.ts`). One `KeyLight` per scene, made in `create()` of the overworld, the
battle, the Lab and the edition's last scene before the scene binds its other keys, so that a key it takes goes no
further. It reads the front panel at each press: the last visible container at depth 100 or more, and in it every
`Text` or `Container` that is interactive, visible and not dimmed below half. A new panel therefore has the keys
without a line of its own. An arrow goes to the nearest plate that way (`nextOf`, the gap plus twice the step to
the side), and Space or Enter emits the same `pointerdown` as the pointer. While no panel is in front, the
keys choose from what the scene gives as its `menu`. In a battle that is the rows of the move menu and, in the
edition, the two plates of the wheel, and Up and Down go round them. In the Lab it is a `room`, the door first, then
the other stations and the guardians (`HubScene`'s `stationButtons` and `guardianPlates`), where each arrow goes to
the nearest one that way at any distance. Each has a `ROOM_NAME`, by which the light comes back to it after its panel.
Up and Down stay in their column in a panel (`COLUMN`) and leave it only where it ends.
- Nothing is lit when a panel opens, and then every key does what it does without the light. In the press grace a
  lit plate takes no press. When a press brings another panel, the light arms the longer grace, as
  `spaceForOnlyButton` does.
- A panel that draws itself anew keeps the light. `renderGuardianHeader` and `renderListColumn` mark it with
  `keepsKeyLight`, and the light goes to the plate of the same label, else to the chosen row, else to the nearest. From
  what stands beside the rows, such as the filter of the Qumatex, it goes to what stands in the same place. A
  new panel that rebuilds itself and uses neither calls `keepsKeyLight` itself.
- `besideTheRows` marks tabs, pages and epochs, which are never the first lit and are not in the way from a list to its
  detail. `passedByKeys` marks the open heading of a list, where a press does nothing. `turnsText` marks
  the two arrows under a text on several pages, and the light goes from the one to the other where the last page dims it. `hasOwnKeys` leaves a panel
  alone, as the one at the great ring. `mayGiveNothing(plate, fn)` makes the light faint while `fn` is true.
- In a battle the light remembers the id and the place of its row and comes back with the menu. On another page of the
  menu it takes the row at the same place.
- A press or a move of the pointer puts it out. The listeners and the work after each update exist only while there is
  a light, so nothing is spent on a screen without one.
- An arrow that was down while a panel was open does not walk until it has been let go
  (`OverworldScene.restingKeys`).
- `showSettingsPanel` calls `keepsKeyLight` itself, since every pick draws it anew.

**The press grace** (`ui/pressGrace.ts`). The second press of a double click lands on whatever has
come up in the place of the first. One clock in wall time covers every scene and panel, since only
one is ever in front: what takes the place calls `armPressGrace()` once it is up, and the handlers
that spend, decide or leave return early while `inPressGrace()` holds. A panel arms the quarter
second (`PRESS_GRACE_MS`), a scene the longer `SCENE_GRACE_MS` at the end of its `create()`; a
shorter one never cuts a longer one off. Armed by: the encounter panel, the pages of the lore and of
the rival's taunt, the release beat, Franklin's four commits, Kondo's Learn, Anderson's doping, a value picked in
Settings, a station of the Lab or a guardian as it opens, in the Lab and in a world, Feynman's streak,
 a battle's questions, the menu of the map as it opens, the title screen's erase popup as it opens and as it closes,
`HubScene.closeDialogue` and `OverworldScene.closeDialogue`, and the `create()` of
`OverworldScene`, `BattleScene` and `HubScene`. Asked by those panels' own buttons, by
`renderStatusAndConfirm`'s and `renderWayOut`'s, by every row, heading and page arrow of a
list (`listDetail.ts`), by the move menu, by the four things that
can be tapped in a world (the Lab hint, the pass prompt, the guardian prompt, the map at the end of
World 10) and Space, by the
Lab's stations, and by both buttons of the title screen's erase popup and its main button (a click only: SPACE there is
no second click). It is never put into `addDialogueButtonAt` itself, because buttons meant to be
pressed in quick succession (Noether's stat points) go through it. For the same reason a panel that
only draws itself again at a row or a page arrow goes through `destroyPanel` and not
`closeDialogue`, so that a list is walked through as fast as one likes. A script presses sooner than any
player, so `scripts/lib/game-page.mjs`'s `clickText` waits the grace out (`pressable`).

**Touch, and what makes the game playable on a phone.** Every action except walking already had
a click target, so a pointer-only device needs the following, all of them additive to the
keyboard paths rather than replacing them. The rule they serve is STYLE.md's "On a phone and a tablet":

- `ui/touch.ts` -- what makes a menu work under a finger. A new plate, row or tab goes through
  `forFinger(plate)` or takes its height from `fingerHeight(natural)`, a caption that a panel caps
  goes through `notePx(scene, basePx, cap)`, plates that have to be equally wide go through `widen(plate, width)`, and `installFingerReach()` (once, `main.ts`) gives a
  touch that meets nothing the nearest target within reach. What `ui/plates.ts`'s
  `standsBehindPanel` names takes no touch from it, neither lights up nor sounds: the screen behind a
  panel or behind the title's `popup`, and the move menu of a battle under `turnLock`. The touch
  and the targets are measured through the camera Phaser names for the touch, since a battle can have two. `component-check`'s `phone:` tests
  measure all three on every panel. The way to the Lab and the offers in a world go through
  `forFinger` as well, and `OverworldScene.showPrompt` sets an offer's own padding back before it lays out the
  next one.
- `index.html`'s `#turn` overlay for an upright phone, the canvas's `100dvh` (a phone's address bar
  comes and goes), and `ui/fullscreen.ts`'s landscape lock.
- `audio/music.ts`'s `visibilitychange` listener, which holds the score while a handheld shows
  another app or a dark screen. On a desktop a tab in the background plays on.
- `scenes/overworld/touchControls.ts`'s `createTouchPad(scene, depth)` -- the four walking
  arrows in the world's bottom-left corner. A handle (`held()`/`setVisible()`/`destroy()`)
  rather than one of `scenes/overworld/`'s per-frame render functions, since the pad holds the
  one piece of state nothing else can derive: which direction is currently pressed.
  `OverworldScene.heldDirection()` reads `held()` beside `cursors.*.isDown`, so a held arrow
  walks exactly the way a held key does (see "Walking" below), and `update()` hides the pad
  whenever `dialogueActive`.
  Every finger that pressed the pad is kept with the plate it is on (`fingers`, by the
  pointer's id) until it lifts or the pad is hidden, so a finger that lifts, on the pad or
  elsewhere, does not end the walk of another. The finger that came onto its plate last says the
  way. One that is over none of the plates stays in the map with `null`, since Phaser sends the
  `pointerout` of one plate before the `pointerover` of the next, and the plate it slides onto
  takes the hold over, so the player turns without lifting the thumb. Only a
  finger or the main button of a mouse holds, read off `pointer.buttons`: `pointer.isDown` stays
  set after a right press whose release went to the browser's own menu.
- The Lab hint is itself the button (`pointerdown` -> `returnToHub()`), and reads "Tap here for
  the Lab" with a finger-sized padding when the arrows are up.
- `BattleScene`'s end-of-battle summary ends on a pointer as well as `SPACE`. It names the key
  where no arrows are up, the tap on a handheld, and both on a computer with a touchscreen.
  Both listeners are armed inside a `time.delayedCall(VICTORY_DISMISS_GRACE_MS, ...)` rather
  than directly in `endBattle`, which covers a stray double-click on the move button that ended
  the fight: it would otherwise dismiss the summary (the one place the fight's physics is stated)
  before it has been read. A question panel arms the press grace (`ui/pressGrace.ts`) as it
  opens for the same reason, since an Ultimate's next question opens inside the click that
  answered the last one. The grace also
  guards the general hazard that any scene-level dismiss listener registered from inside a click
  handler faces: Phaser's `InputPlugin.processDownEvents` emits the scene-level `POINTER_DOWN`
  for the same press that registered the listener, so a listener armed on the spot fires
  immediately. Any other such listener needs the same treatment.

Whether the arrows are drawn is the Settings station's Touch Controls row (`data/settings.ts`'s
`TOUCH_CONTROLS_PRESETS`, `touchControlsActive()` resolving `'auto'` through `isTouchDevice()`,
`fingerWalks(registry)` the answer for the save in play, which every hint that names a key or a tap asks),
persisted as `SaveData.touchControls` and read fresh on each world entry. `main.ts` asks for
three active pointers so an arrow can be held while the other hand taps, and `index.html` sets
`touch-action: none` so a drag on the arrows walks rather than scrolling the page.

**Whenever any of that changes, update the "Controls" section of `docs/playing.md` in the same edit.** It is
the only player-facing statement of what the inputs are, and a control the game has but that page
does not is a control most players never find. The standing goal is that the game becomes
playable on the keyboard alone, which is what a console port would need. The Lab's stations, its guardians, the title screen and the settings still
need a pointer. A click-to-move overworld would do the same for the
mouse alone.

**The gate interaction: approach, read, press.** `WORLDS.md` §4 is the spec. Both of a world's
passes share one grammar, and it lives in four methods on `OverworldScene`:

- `gateAtPlayer()` -- which pass the player is standing at, if any: the mouth row or the throat
  row itself (the throat becomes walkable the moment its rival falls, and the offer to cross has
  to survive the player stepping into the gap they are being offered), within `PASS_HALF_WIDTH`
  of the forward throat; or on `startTile` or any row behind it for the backward one, while the
  player faces back (`facesBack`). `tryMove` sets that from the last press up or down, also where
  there is no ground to step on, which is how World 1 is turned around in; a press sideways keeps
  it, and a scene that comes up begins without it. So the offer on arrival is never the way back.
  The road on those rows is `generators/shared.ts`'s `carryEntryRoad`, called by `mapgen.ts` for
  every world after the first: the entry throat carried to the grid's near edge. They are pass rows
  (`passZoneRows`), so nothing spawns there, and `scripts/mapgen-check.mjs` requires the road and
  allows no ground behind the start wider than it.
- `updateGatePrompt()` -- called every frame from `update()`. Shows/hides `gatePrompt`, the HUD
  prompt (`fontPx`, so it obeys every text-size preset), and sets it interactive exactly while it
  is visible, so clicking it and pressing the key are the same action on the same object.
- `showPrompt(prompt, label)` -- places an offer's plate, the pass's or a guardian's, clear of
  the player's own crystal, both standing on `promptBottom`, just above the Lab hint: centred
  under the crystal where it reaches no higher than the crystal's shadow (`PROMPT_OVER_FOOT`),
  and otherwise to the right of the crystal, wrapped to the space left there and stepped down in
  size, to `NOTE_PX` at the least, where one word is longer than that space. With the walking
  arrows up it is always the right. The layout runs only when the label changes, since the
  callers ask on every frame, and it runs inside `layThenDraw` (`ui/text.ts`), which only measures
  the label until it stands and then draws it once. The name of an enemy
  comes through `enemyLine` (`ui/enemyLine.ts`), a line break that holds only where the offer wraps.
- `gatePromptLabel(gate)` -- what the prompt reads: challenge the named rival, cross into the
  named next world, "study the map" beside the map at the end of World 10, or go back to the
  previous world / the Lab.
- `confirmGate()` -- the commitment at a pass, reached from the prompt's own `pointerdown` and
  from `confirmAction()`. Backward: `returnToPreviousWorld()`. Forward and shut:
  `showRivalEncounter()`. Forward and open: `crossPass()`. World 10's open pass takes no press, since
  it is walked through into the open place behind it. Beside the map there (`gateAtPlayer() === 'map'`)
  it is `showFinalePanel()`, which ends in two buttons, "On to Epoch N" or "Study the map" (both `showOverlookPanel`, see "The
  open place at the end of World 10") and "Farewell", which closes the panel and leaves the player
  standing at the map with the offer live again.

The same three steps carry the other thing a player walks up to, a guardian they have already
met, in three more methods:

- `guardianAtPlayer()` -- this world's guardian when the player stands on their tile or any of
  the eight around it, and `metGuardians` already holds them. Before that first meeting the
  offer is absent: the walk onto their row is the introduction
  (`maybeReachMiddle`/`maybeAutoOpenMiddleDialogue`).
- `updateGuardianPrompt()` -- called every frame from `update()`, alongside `updateGatePrompt()`.
  Drives `guardianPrompt`, its own HUD plate placed by the same `showPrompt` and in the same style
  as the pass prompt, hidden while a panel is open, while walking, or while a pass offer is live.
- `talkToGuardian()` -- opens that guardian's panel through the shared `openGuardian()`.

`confirmAction()` is what Space is actually bound to: a pass offer first, the guardian
otherwise. Every offer takes Space at once, so a player who came back over a pass can turn around in
its mouth, and a steady Space through the pages at the entry of a world ends there, since the way back is not
offered before the player turns toward it. A rival's challenge and a
mirage's end on a panel that Space does not press, so the rhythm stops there, also after a lost fight
at a pass. After a won one (`justWon`) Space closes the summary and does not cross the open pass: `spaceTakes(gate)`
waits for a step (`walked`, set by `tryMove`), or until Space has rested for `SPACE_RESTS_MS`. The prompt says
"Click here" for as long, and a click or a tap on it works at once.

`hidePrompt(prompt)` takes either offer off the screen, with the `true` that has
`disableInteractive` put the cursor back: Phaser sends no `pointerout` for an object that stops
being interactive under the pointer, and the hand would stay over empty ground.

`crossPass()` fades a full-canvas rect to `PANEL_BG` over 420ms and plays `showStoryBeat` over
that fade, so `STORY_BEATS` cannot stack against the board or the horizon reveal the player is
looking at. `showStoryBeat(completedWorld, onDone)` tells a beat once per save
(`data/story.ts`'s `hasSeenStoryBeat`/`markStoryBeatSeen` over the save field `storyBeatsSeen`),
marks it on "Onward", and goes straight to `onDone` for one already told, for a world with no beat
and, after marking it, with Story Screens off. `create()` is its other caller: on the first entry
to a world (its lore unread) whose previous world's rival stands beaten, it runs ahead of
`showWorldLore`, for a player who came by the Lab's door or by Bloch and never crossed that pass. `returnToPreviousWorld` calls `advanceToWorld(world, 'goal')` -- the second param
threads through `OverworldInitData.enterFrom` and `create()`/`generateMap()`, which overrides the
freshly generated `playerTile` to that map's *pass mouth* (`goalTile.y + 1`, never the throat,
which is the rival's tile whenever that world's rival still stands) and marks `reachedGoal = true`.

**Arrival alone does nothing.** No tile in either pass opens a panel, starts a fight or switches
worlds on contact (the end of the road behind ultraquantum World 10 is no pass, and it does); `tryMove`'s `onComplete` only runs the ordinary encounter/token/row checks. A
step onto a pass tile is a genuine no-op at the panel level, which `component-check`'s
`standAtPassMouth` asserts explicitly -- and which any future clicker has to know, since "nothing
opened" there is correct rather than a stuck panel.

**The rival holds the throat.** While `isRivalDefeated()` is false, `tryMove` refuses any step
onto `goalTile.y`. The way is barred by the thing barring it, and `maybeReachGoal` therefore fires
on the mouth row (`y <= goalTile.y + 1`) rather than on the throat, which would otherwise be
unreachable while the gate is shut.

**Gate scenery.** `OverworldScene.spawnGateSprites` puts one `WorldSprite` in each pass. Backward:
a board (`art/passBoard.ts`'s `makePassBoard`, `BOARD_SPRITE_SIZE = 34`) naming World N-1, always
present since the way back carries no state -- except World 1, whose backward exit carries
no landmark at all, because it leads to the Lab and the Lab is not a place, so there is no
world there to name. Only a crystal, a guardian and a cloud of qumatessence hover over the
ground in this game, so a structure floating at the world's edge would read as a misplaced
creature rather than as a way out; the approach prompt is what says the Lab is back there. Forward: a board
naming World N+1 on the right edge of the throat's own row (`PASS_BOARD_LANE`, worked out from how far apart the
posts are, `BOARD_POSTS`), spawned only once the rival is beaten, and never in World 10. Boards set
`WorldSprite.still`, which suppresses the wander/bob a loose hovering crystal carries -- a
signboard nailed to two posts does not drift. (The goal-tile golem sets it too, for its own
reason: see above.) The name is a `Text` *inside* the container rather than a
`WorldSprite.label`, so it projects and depth-scales with the posts and is legible only on
approach.

**Depth sort.** `updateWorldSprites` assigns `setDepth(30 - depth)` per frame from each sprite's
own projected depth (label at `+0.5`), so every actor standing on the map -- wilds, tokens,
guardian, rival, boards -- sorts against each other by distance rather than by creation order.
Under the player (40) and well under any dialogue (100).

**World 9's rival has no fixed type, unlike every other world's.** `data/materials.ts`'s
`getRival(world, rival9Type?)` takes an optional second param that only world 9 reads --
`getRival(9, t)` builds `rival9Golem(t)`, a `Material` whose `type` is whatever's
passed in and whose name is looked up per-type from `RIVAL_9_NAMES` (a polycrystalline-golem
name for each of `RIVAL_9_TYPES`' 8 members, same "real compound's polycrystalline form"
naming `WORLD_RIVALS[1-8]` uses) and whose moveset is looked up the same way from
`RIVAL_9_MOVES` (that type's own signature quasiparticle in its decohered `GOLEM_MOVE_IDS` form,
plus `thermalFluctuation` in the second slot); every other world ignores the param and returns its fixed
`WORLD_RIVALS[world]` entry. Because this rival is built by a function rather than declared
as a `WORLD_RIVALS` row, `scripts/content-lint.mjs`'s "every opponent's moves must be
hostable by its own type" check reaches it through those two tables instead: it holds both
to covering exactly `RIVAL_9_TYPES` and holds each signature move to `MOVE_COMPATIBILITY` and to being a decohered golem move. `RIVAL_9_TYPES` (8 of the 14 `MaterialType` values -- metal,
quantumSpinHall, superconductor, metallicMagnet, insulatingMagnet, quantumSpinLiquid,
multiferroic, chernInsulator) and `rollRival9Type()` (a uniform pick from it) live in `data/materials.ts`
too. `OverworldScene.resolveRival9Type()` is the one caller that actually rolls: it reads
registry/save `rival9Type`, rolling and caching a fresh one via `rollRival9Type()` +
`persistFromRegistry` the first time it's ever called for that save, so every later call
(the goal-tile boss preview, the rival battle itself) returns the same cached type instead of
re-rolling. `OverworldScene.getWorldRival()` is the shared wrapper both `spawnBossSprite` and
the rival-battle code path call -- it passes `resolveRival9Type()` for world 9 and `undefined`
for every other world, so callers never need their own `this.world === 9` branch.

**World 10's rival has no fixed type either, unlike World 9's, decided live in `BattleScene`
rather than rolled once per visit.** `data/materials.ts`'s `WORLD_RIVALS[10]` ("The Adapted")
carries a placeholder `type` (never read once a battle starts) used only for the pre-battle
overworld/dialogue preview -- `BattleScene`'s own `adaptedForm` field (`Material | null`,
non-null only for `this.isRival && this.world === 10`) is this fight's actual live
type/look/name, read through the `opponentView()` helper everywhere the opponent's identity
matters (`resolveHit`'s mismatch check, `moveButtonContent`'s `!!2x` preview, `drawTurnPreview`,
every opponent-identity log line, `endBattle`'s flavor/blurb) instead of `this.wild` directly.
Set in `create()` to mirror `getPlayerMaterial`'s own current type (its look stays "The
Adapted"'s own until the first transmutation, and its name for the whole first stage --
the later two stand under `FINALE_STAGES`' own titles). `resolveHit`'s `checkEndOrContinue` calls
`transmuteAdapted(effectiveClass)` once per player Attack/Analytic/Ultimate move that lands
on a still-living Adapted (a whiffed Ultimate doesn't, guarded by `!whiff`; Kondo's self-buff
moves never reach that function at all, see `resolveHit`'s own early return) -- it reverse-looks-up `data/materials.ts`'s
`typesHosting(moveClass)` (every `MaterialType` whose `MOVE_COMPATIBILITY` list actually
includes that class), picks a real compound of one of those types at random from `allCrystals()`,
leaving out the one it is wearing (`adaptedAs`). `formAgainst` makes this pick at the cast, so that
its golem is painted while the attack flies. At the landing The Adapted
takes on that compound's type and look and keeps its name (the compound
is named only in the log line, `WORLDS.md` §6),
rebuilding `opponentCrystal`, redrawing the move menu (`drawMoveMenu`, so every button's `!!2x` tag is a mismatch check
against the form the player is now facing) and adding the change to the end of the hit's own log
line. `adaptedAs` keeps the compound's own name, which the closing summary of a lost first stage
looks its blurb up by. The boss banner stands through a reshape, since the name on it is every
form's and its bar is still running out the hit that set the reshape off. Both rebuilds happen
inside a tween's `onComplete`, i.e. inside Phaser's own game step, so anything either throws
kills the `requestAnimationFrame` loop and freezes the canvas rather than just stalling the
turn; `component-check`'s Test 4d drives this path once per move class and watches
`game.loop.frame` for exactly that. `this.wild.moves`
(its actual attack moveset) is never touched by this -- only its defensive identity is
dynamic; HP was never tied to its identity in the first place (`opponentMaxHp`, see "Max
HP" below, stays fixed for the whole stage).

**That fight is the first of three stages in one scene (DESIGN.md §6).** `BattleScene`'s
`finaleStage` (`0 | 1 | 2 | 3`, 1 from `create()` for `isRival && world === 10`, 0 for every
other fight) and `finalePool` (what the standing stage throws: `wild.moves`, then the player's
ordinary moves, then `ORDINARY_MOVE_IDS`) are live state beside `adaptedForm`, reset in `create()`
like every other battle-ephemeral field. `resolveHit`'s `checkEndOrContinue` routes a zero
opponent bar on stages 1-2 to `advanceFinaleStage()` instead of `endBattle(true)`: the log line,
`setStatus(false, null)`, then `playTransmuteGlow` hiding the old container at its peak
(`setVisible(false)` + `setTweensPausedDeep`, never destroyed there -- every effect anchor is a
thunk to `opponentCrystal`), then after `TRANSMUTE_HOLD_MS` the stage screen
(`renderStagePanel`, the `renderQuestionPanel` idiom with one button, SPACE/tap after
`VICTORY_DISMISS_GRACE_MS`; skipped when `storyScreensEnabled` is off), whose dismissal runs
`standFinaleForm(stage)`: `adaptedForm` becomes the stage's form (stage 2: `playerMaterial`
spread under `FINALE_STAGES[2].title` with the ordinary-moves pool; stage 3: a `sampleEnvironment()`
pick under `FINALE_STAGES[3].title` with every ordinary move), the old container is destroyed and
`makeModelOfYou`/`makeQuantumAdapted` built at `opponentPos` with `footDrop: SHADOW_DROP`, both
bars refill (`finaleStageHp`; `playerHp` set to `playerMaxHp`, written back to the registry and persisted), both
statuses clear, the round state resets and the plate/bars/menu/turn row redraw before
`turnLock` releases, `VICTORY_DISMISS_GRACE_MS` later, so the second tap of a double tap that
closed the stage screen cannot pick a move -- it is held from the KO to that point, which is what
keeps `component-check`'s `waitTurnFree` honest. `opponentAction` reads `finalePool` in the finale
and, on stage 3, filters to the moves whose class `canHost(playerMaterial.type, ·)` rejects;
`rollQuantumForm()` re-samples the stage-3 form where `runNextSlot` ends a round (not in
`beginRound`, which runs lazily inside `playerAttack` after the pick), retints the cloud and
redraws the menu's `!!2x` tags and the turn row, and adds its clause to the end of the round's last
line (`addToLog`; `followUpRoom` had that line sized for it). `opponentExtent()` picks the hud.ts pair for
the standing form (plate, aura); `opponentIconKind()` picks the turn-row icon. Stage 3 is
built at `QUANTUM_SIZE_SCALE` times `BOSS_CRYSTAL_SIZE` and holds the arena pulled back:
`arenaZoom` (1 for every other fight, reset in `create()`) is set to `QUANTUM_ARENA_ZOOM`
before the plates are drawn, and `settleArenaZoom()` splits the HUD camera off the way
`pullBack` does, rebuilds both plates (`drawOpponentPlate`, `drawPlayerPlate` -- the player's
plate is held in `playerPlate` for exactly this) and eases the main camera to the rest zoom
without ever merging the cameras back. `hudPoint(x, y)` maps an arena point to where it sits
on the HUD at the rest zoom (the camera zooms about the field's centre), and every HUD
element anchored to an arena object -- the player's nameplate -- is placed through it; the
rival's boss banner sits on the top rail and stays put at any zoom. The stage
also lays `makeQuantumReach` into the arena, moved to the display-list slot directly
after `backdropImage` (the baked backdrop, kept for exactly this), so it renders under
everything the arena adds after the bake. `pullBack`
pulls back to `ARENA_ZOOM_OUT * arenaZoom` clamped at `ARENA_ZOOM_FLOOR` (where the painted
overscan still covers the viewport) and eases in to `arenaZoom`, merging the cameras only at
rest zoom 1; Franklin's floor halo is arena-tagged so it follows the crystal under any
pull-back. `endBattle`
sets `battleOver` first and shows `finaleVictoryLineFor` for a stage-3 win and
`finaleDefeatLineFor` for a loss at stage 2 or 3, in place of the compound-keyed greeting and
blurb (a stage-1 loss keeps those, for the real compound the Adapted was wearing).
`sampleEnvironment` leaves out the compound the cloud is answering as now, so each round is a
different one. `battleOver` and `lastOpponentMoveId` are public probe fields for
`component-check`'s Test 4e, which plays the chain through and asserts each stage's rule.

**Progression is exclusive to the pass.** No panel anywhere offers a progression action:
leaving a world is something the player walks to and presses at (`confirmGate`). Every guardian
panel closes with a plain Farewell in its bottom right corner -- `renderWayOut` in the list+detail
panels, `renderFarewellFooter` in a panel without columns -- so no
guardian panel can trigger that world's rival fight without the player walking to the pass. A
future panel needing a progression action still routes it through `confirmGate`'s own paths
rather than growing a button of its own.

**Overworld terrain rendering.** Painting the ground splits in two, and new terrain work belongs on one
side or the other. `scenes/overworld/terrain/plan.ts`'s `buildTerrainPlan(src)` (reached through
`OverworldScene`'s memoizing `terrainPlan()` accessor) reads the grid, handed to it as a `TerrainSource`
(`walkable`/`regionColor`/`biomeOverride`/`featureCores`/`flowerMap`/`midTile`), and classifies every
tile into a `TerrainTile`: its kind (one per off-path material, resolved from the biome's own
`wallTheme` by `offPathKindOf`, which is the single resolution both the plan and the lateral margin
use), its resolved `Biome`, its region tint, whether it carries decoration, whether it is a
`featureCore` -- an impassable tile a generator built its shape around and the finished grid still has
blocked, which the world's own material draws its named feature on: `materials/ice.ts` a vortex pit,
`materials/bog.ts` a local moment, `materials/palms.ts` one of the palms in the sand (that world's
two lattices meet here -- a core carries a palm wherever the generator put one, and every other
impassable tile asks `isPalmSite`, the grove's own lattice, in the same rows as those in the sand (`TerrainMaterial.standsOn`); a core there is also `planted`, drawn as
road with a palm on it and with no bank around it) -- and, on every tile of a
feature's disc, the core included, a `feature` (`TileFeature`: its offset from the core in tiles and the
feature's radius), which is how the melt water of the Vortex Glacier knows to carry no floe over the
vortex painted whole across those tiles. An impassable tile of the Defective Volcano is `molten`: lava
whatever patch it would belong to, since a patch is a piece of the plain. The plan also carries
`features`, the surviving cores themselves (`survivingFeatures`): each core the grid left blocked, with
the largest radius around it the grid still has blocked whole (`discBlocked` over the same disc
`discIsland` punches), since a feature drawn whole across a walkable tile would be paint on the road.
That is what a material that draws its feature whole rather than tile by tile walks each frame
(`materials/ice.ts`'s `drawVortices`). Both come down from the generator rather than being recognised
from the shape, and deliberately so: a blocked tile ringed by walkable ground is also what an ordinary
corridor pinch and the headlands of the guardian's row look like, so inference draws pits where the world has
none and misses the ones it is named for. A region tint *colors* its biome's material rather than
replacing it: the Winding Borders' dead domain hues color its boulders and the ground under them. That
pass is camera-independent, so it covers the whole grid rather than just the visible window -- a shape
spanning the window edge stays one continuous shape -- and the whole `TerrainPlan` (`tiles`,
`farEdgeRow`, `contours`, `features`, `borders`) is cached in `OverworldScene.terrainPlanCache` for as
long as the grid stands still. The same pass also traces the contours via `art/contours.ts`'s
`contourSteps`, which follows the walkable/impassable boundary on the tile lattice and smooths it
(Laplacian on the lattice corners, then Catmull-Rom through them) with no bias to either side, so along
a straight run the drawn edge sits on the grid line the movement grid itself collides against.
`MAX_OFFSET` (`sqrt(2)/4`) caps how far a corner travels, radially rather than per axis: that is
simultaneously the clearance the curve keeps from every tile centre -- the margin an entity standing on
a tile gets -- the travel a 45-degree staircase needs to reach a clean diagonal, and small enough that a
deformed tile polygon cannot fold over itself. It hands back per-tile ground-plane geometry in tile
space: a curved `outline` (wound like the plain quad, so the two are interchangeable at the draw call),
`shadow`, the stretches of the boundary with their points and, a little off them, the same points moved
out of the tile, which give each piece of the edge its normal (`terrain/bank.ts`'s `facesOf` is the
reader), and the walkable side's `rim` polyline. Both tiles sharing a boundary reference the same curve
points, so the two fills abut exactly rather than overlapping or leaving a sliver. A tile away from any
boundary gets no entry at all and is drawn as its plain projected quad. Given a `ground` grid
(`biomeOverride`, passed only when the map has patches), the trace also follows the seams between two
grounds on one side of the boundary, after it and without moving it: both tiles take the same curve in
their `outline`, and a `fade` strip on each side names the tile whose colour is laid over it.
`rampTints` then works out each tile's `tintShare` and, on the rows where World 1's branch tint is
coming on, the `tintSteps` that paint one row in several strengths; the saved `regionColor` grid holds
the full tint. That trace is the expensive part of the pass (a few ms for the whole grid) and, like the
plan itself, must never be reached for per frame.

`terrainPlan()` builds two things together: the plan and the heights of the land (`reliefCache`,
"The land has a height" below). `create()` calls `checkTerrainPlan()` after the
`generateMap()`/`restoreMap()` branch. Phaser reuses the same scene instance across every
`scene.start`, so a plan can outlive the visit it was built for. The check compares each field of the
`TerrainSource` with the one the plan was built from. After a fight they are the same objects, so the
plan, the heights and the rows built from them are kept, which is most of the wait at the entrance.
Otherwise the plan and the heights are dropped. The comparison is by reference, so anything that
mutates the grid in place has to drop the plan itself.

**Two ways to draw the land.** `scenes/overworld/terrain/paint.ts`'s `drawTerrain(view)` runs on every
frame and takes one of two paths. Where the graphics card can keep the land (`view.gfx` is a
`LandLayer` and `reliefInView()` has heights) it is `drawKeptLand`: each row of tiles is turned into
triangles once, and a frame only says which rows are in view. Otherwise it is `drawLevelLand`, which
projects and fills every row on every frame, on a level plane. The second path serves the Canvas
renderer, `?vectors=phaser` and `?relief=off`. A change to the look of the ground has to be made for
both, and the two share as much as they can: the plan, the row colours (`terrain/rowColor.ts`), the
materials, the liquids' shapes (`pools.ts`'s `coversOf`) and the faces of the bank (`facesOf`).
Both sweep the rows from the farthest to the nearest: `firstRow` is `KEPT_TILES` (24) ahead
for the kept land and `DRAW_DISTANCE_TILES` (28) for the level one, or the first row that is still thick enough on screen (`MIN_ROW_PX`, `MIN_LEVEL_ROW_PX`), and
`lastRow` is `PAST_CAMERA_ROWS` (3) behind the player.

**The kept land** is three modules.

- `terrain/landMesh.ts` holds the memory of the card. `LandLayer` is a `FastGraphics` that also draws
  `Piece`s, the triangles of one row in tiles and not in pixels. Its shader projects them, lifts them by
  their height and puts the air of their distance over them, and it sways the grass with
  the wind. What lies over what does not follow from who is drawn last: every vertex has a place in the
  order from the skyline to the player (`orderAt(row, layer)`), which goes into the depth buffer. All that
  is solid is drawn first, the nearest first, so land behind a hill is never painted, and then what one
  sees through, the farthest first. On a phone the pixels painted twice are most of the cost of a frame.
  At one row the order is `Layer`: the land of the row, then what lies flat and what stands on the row
  beyond, then the bank and the road of the row, which lie higher and nearer than both. So a hill hides
  what is behind it, and the road hides the foot of what stands behind it. `Look` says how a vertex takes
  the air: ground, object, shadow, line, bank or the canyon's rock. The road past the pass goes down to
  the height of the land beside it and over to its colour with the camera's distance to the pass (`ROAD_FROM`),
  in the same shader, so no row is built again for it. `addLandLayer(scene)` gives a plain Graphics where
  `vectorsByPhaser` holds.
- `terrain/landRows.ts` builds the rows. `addGround` gives the ground of a row, one for all distances: the
  land, the bank, the road with its rim, seams and phase borders, the shores and the pieces of the
  liquids. `addStanding` gives what stands on it, recorded from the material at three distances (`SIZES`),
  since a material draws more of an object the larger it stands. A whole row goes from one of these sizes to the
  next on one frame, at the distances `SIZE_TO` of `terrain/standing.ts`, so the sizes have to agree there: what
  the farther one leaves out has to be gone by then. That is what `standing.ts`'s `getsSolid(tile, size)` and
  `growsIn(tile, size)` are for. A material multiplies the alpha of a part by the one, or its width and height by the
  other, and asks `standingPoint` for the part's point after it (`swaying` as well, if it sways). Drawn live they give the share for
  the distance. In a recording they give 1 or 0 and the card does the rest: the distance goes with every
  vertex (`LandWriter.comes`), and the shader fades the part or draws it back to its foot. A part that gets solid
  is one of those the card draws as seen through, so it costs a little more than one that grows. The canyon's strata come in over
  the same share of their distance, but the shader mixes their colour out of the mean of them (`strataMean` in
  `materials/canyon.ts`) and they are solid all the while: as a layer over the rock they would also lie over a
  nearer pillar of the same row, and leave it on one frame. So a row of rock has only two sizes (`sizeOf`). Without the kept land every object is drawn again on each frame, so there
  the finer parts come in nearer the camera (`DRAWN_TO`), a palm has fewer leaflets (`BROAD_DRAWN`) and the canyon's rock is
  cut more roughly (`DRAWN_CUT`), and these too are the same at every distance. `npm run perf-check` counts that path. `scripts/lib/land-sweep.mjs` measures it ("Checking for pops" in
  `DEVELOPMENT.md`). A material's object is drawn once per
  variety and size and then copied; `terrain/variety.ts`'s `varietyOf` maps a tile to one of 128
  varieties. What stands nearer than `NEAR_TILES` (0.7) is drawn by its material on every frame, because
  it can stand in front of the crystal and be see-through. `prepareLand` builds the coming rows ahead of
  their time in slices of about a millisecond (`SLICE_MS`), so a step of walking never has to build a
  whole row. Rows more than `KEPT_ROWS` away are forgotten. A row of the open canyon has rock and no land: `buildRock` takes it from `canyon.ts`'s
  `rockOfRow`. The rows of the last two plans are kept, the
  world and the arena, and they belong to one plan and one crystal colour.
- `terrain/ground.ts` lays what is drawn on every frame over the same land. A material works out its
  shapes on the level plane, and `layOnLand(g, how)` sets `FastGraphics.bend`, which moves each vertex to
  the height of its ground point: `'on'` follows the land beside the road, `'road'` the road, `'off'`
  leaves the drawing alone. On the level land `'ground'` gives each vertex its air instead.

So the rule for new work is this: what does not move goes into the rows, and only what moves or is near
the player is drawn on every frame.

**The order of a frame.** On the kept land: plain ground or the near floor of the canyon, then row by
row the ground, the drifting floes, crust and rain (`drawAdrift`), the swells, the flat marks, the vortices
whose near rim is on that row, and the objects, with the light of the pass and the glow at the guardian on
their own rows; at the end the Devouring Mirror's network. The road lies over all of the network and over all of
the canyon's rock, by a place in the order higher up (`OVER_ALL`). Behind the rows, in layers of their own,
lie the backdrop (`drawBackdrop`: the mist on the skyline, and under it the depth of the canyon or plain
ground, which only a crack in the land would show) with the life of the sky, the far country and what stands on it. Where the land ends at the sea to the north there is no backdrop, and the sea has the mist on the skyline. On the level land all of the ground comes first, then the air, the flat marks, the
liquids, the edges of the road, the network or the vortices, all shadows and all objects. After either
path come the strikes of the Storm Flats or the event horizon. `AccentTile.depth` and `haze` are the fog
and the air's colour at that tile's distance, so a mark takes its own share of the air. On the level land
the ground itself takes the air in one of two ways: per vertex on a `FastGraphics`, or through the picture
`view.groundAir` where the layer is a plain Graphics (`sky.ts`'s `addGroundAir`). Under Canvas the landmarks have
no air of their own: `addHorizon` gives a layer right over them, `Horizon.mist` (`view.mist`), and `drawBackdrop` puts the mist on
the skyline there, where it covers their feet and clears toward the rows. With `?vectors=phaser` they do have
air of their own, so there they stand over `view.groundAir`.

When the camera stands near the grid's left/right edge, `drawMargin` continues each row's edge tile past
the grid as impassable ground (same biome/tint/accent), so the frame never shows the bare backdrop in a
stair-stepped strip where tiles run out; the kept rows do the same out to the widest lane in view. The
traced outline of the grid's own edge tile can stand up to `art/contours.ts`'s `MAX_OFFSET` in from the
grid line (a walkable one gives up a rounded corner, an impassable one a thin wedge wherever it shares a
smoothed corner with a walkable tile), and a strip of the same flat ground that wide lies under it
(`drawEdgeTucks` on the level land, `tucks` in `landRows.ts`). A row's strip is drawn before the tiles
of the row *beyond*, whose outline and rim curve into this row's square: drawn with its own row it would
cut a notch out of that rim. The near edge has its continuation in the plan itself: `plan.ts`'s
`continuedSouth` repeats the grid's last row `SOUTH_ROWS` more times in `tiles` and in the walkability
the contours are traced from, since the Restless Coast's beach (and a Devouring Mirror that borrows its
shape) is walkable down to that row and the camera there sees a little of what lies south of it. The lit
borders between two bulk phases that touch (world 3's shape) come with their row: `terrain/borders.ts`'s
`buildPhaseBorders` works them out once in the plan, per row, with one list each for the repeated rows
beside a road that runs on and past one that stops, and they are drawn in the row's path colour
(`drawPhaseBorders` on the level land, `landRows.ts` with the same widths on the kept one). They end on
the traced outline where they meet the ledge. The ground that continues a seam past the grid takes the
nearer phase (`TerrainTile.marginTint`, `plan.ts`'s `fillMarginTints`), so a border runs on there too.
There is no per-tile seam stroke, so a run of same-kind tiles reads as one region, and `plainRun` draws
such a run as one strip. A ground color carries no air in it (`rowColor.ts`'s `rowGround`, memoized per
row); the fog is `terrain/color.ts`'s `groundFog(depthRatio)`, the one curve all of the terrain reads. In a fight each tile of
the land is longer, and `setRelief` tells the curve by how much (`setTileLength`, `eye.w` in the shaders).

**The land has a height** (`terrain/relief.ts`). `buildRelief(plan, neighbours, seed)` works out one
height per tile corner, once per plan, from the `Landform` of the world's `wallTheme`
(`LANDFORMS`: a slow swell of the whole country, hills and hollows beside the road, dunes, ridges,
terraces). The grid that the player walks stays flat, and no rule of the game reads the relief. It is
seeded by the map (`reliefSeed`), so the same map has the same hills on every visit and in its arena. Three rules hold it in check. The
road is never hidden: `keepRoadInSight` lowers a hill that would reach over the line from the camera to a
piece of road within `IN_SIGHT` rows; with `reliefSteps`'s `eye` it asks this only for the one viewpoint of the arena. What
is liquid is level, and the land of such a world rises out of it above `DRY`. The walkable ground
takes no light and shade from its slope, since it reads as one flat colour. The canyon's ground is level,
and `Relief.rocks` holds how high its tops stand. `setRelief(relief, camX, camY, low?)` puts the heights in view
for a frame, with the eye `low` tiles under its place over the player (`stoopFor`, for a fight and the way into it), and the camera rises and falls with the player, so the crystal stays put on screen. Whatever
is placed on the ground asks `riseAt(lane, ahead, scale, drop)` how many pixels to move up. The heights are
worked out ahead of time as far as the rows go, and `heightOf`/`rockHeightOf` give the height of any point
farther off (`Relief.beyond`), of the same forms. A height is the same from every distance: nothing eases it
in, so on a walk toward a hill only the camera moves it.

**The country past the rows** (`terrain/farGround.ts`) is a second `LandLayer`, behind the landmarks. It
goes on from under the last rows to `COUNTRY_TILES` (76), where the air has all of it, as one surface: pieces of
2 x 2 tiles (`TILES`), wider ones far to the sides (`WIDE`), and single tiles inside the grid, each in its own colour as in the rows, so the road and the water
keep their edges from one to the other. All pieces have one size, so no hill changes its shape in sight. The heights are `heightOf`,
the colours those of the rows (`groundColors`, `landRows.ts`'s `risenOn` and `lit`), and the road has its side in the
colours of the bank. In World 10 the road there takes the traced outline
(`plan.contours`) as in the rows, and lies over the land of the next stretch (`roadOrder`). In the open canyon there is no land but the road, with sides of rock, and the pillars as plain
blocks (`canyon.ts`'s `pillarsFrom`). Which pieces are drawn is chosen once for each tile the player is on (`lay`). A piece is built once, the coming ones a little on every frame, and stays for as long
as the plan. At the entrance of a world the ones past `LATER_TILES` (48), which are nearly all air, come over the first dozen
frames in the same way. All countries write with one `LandWriter`, so where another one is drawn, as that of an arena, a stretch
that is half built is given up and begun again later. What stands on the rows fades in between `SEEN_TILES` (landMesh.ts), and so do the liquids and the marks on the
ground (`Look.Mark`), which the far country does not have. While something does, it is drawn with what one sees
through (`addLand`'s `thin`).

Where the land ends at the sea to the north (`plan.coast.north`), the country ends with it. No stretch is built past
`plan.farEdgeRow`, and the tiles at the coast are cut with the beach, the foam and the shallows by the same code as in the rows
(`landRows.ts`'s `shoreParts` and `shore`). `drawBackdrop` fills only from the coast down, landmarks that would stand
in the sea or within `SHORE` tiles of it are left out (`farLand.ts`), and the banks of mist thin out before it.

`drawFarGround`'s `behind` draws what is behind that country, the life of the sky and `drawBackdrop`, into the same
layer at its farthest place. In World 10 the sea lies between the two, so there the life of the sky is a layer of its own
(`skyGfx`). So the card leaves out what the land hides, and changes its program once less than with a layer
more. `backdropTo` is how far down that goes: to where the last rows lie lowest.

In that country what lies over what goes by distance alone: `farOrderOf(row)` for the land and `farDepthAt(ahead)`
for a picture are the same place in the depth buffer, and `farAirPipeline` tests a picture against it. The far
country has the farther half of that buffer (`FAR_PART`) and the rows the nearer one (`NEAR_PART`), so nothing is cleared
between them. Phaser's `rebind` clears the depth buffer each time. After the far country that is left out (`landMesh.ts`'s
`rebind`), or the pictures would find no land in it. After the rows it has to stay: a depth buffer that is still in use
at the end of the frame has to be saved by the card, which costs a small one 7 % of the frame.

None of these modules reaches back into the scene. `OverworldScene.terrainView()` assembles a
`TerrainView` once per frame -- the three layers (`gfx`, `standing`, `front`), the plan, the camera
position, the scene's own biome, `midTile`, the player's colour, the clock, and
the haze blend/memo -- and every drawing function takes that context as a parameter, the same
written-against-an-interface split the guardian panels use with `GuardianPanelHost`. It is also what
lets the battle arena be drawn by the same code (`battle/arenaLand.ts`). `TerrainView` widens `sky.ts`'s
`AtmosphereView`, which widens its `HazeView`, so a function that only needs the haze declares only that
much.

**The edge of the road is a step** (`terrain/bank.ts`, `STYLE.md`'s "Smoothed ground"). `BANKS`
holds the height of the step and its two colours per `wallTheme`; a new `WallTheme` needs a row there, or
null where the material draws its own rock. `facesOf` cuts a path tile's stretch of the boundary into
faces with their light, cached per contour, at one or two steps of the outline to a face. On the kept land
everything beside the road lies lower than the road by that height (`landRows.ts`'s `dropOf(theme)`), the
bank is a real side between the two, and the shader drops the faces turned away from the camera. So the
near side of a pool hides what lies under it. On the level land `drawBank` keeps the faces turned to the
camera's eye (`facesCamera`) and fills each as two gradient triangles from the lit lip to the dark foot:
the side hangs below the boundary and covers a little of the ground beyond it, and `roomAt` measures how
much open ground lies in front of a point, so that the near lip of a narrow hole hides the foot of its far
side.

**The border country** (`terrain/border.ts`). `borderAt(view, gy)` says how much of a row is the
neighbouring world's: from nothing seven rows (`BORDER_ROWS`) before the pass to half at the pass and
all of it seven rows past it, and from half downward over the first rows of a world. `rowGround` mixes
the two grounds and the two roads by that share, with the colour running through each row from its far
to its near edge (in the vertices of a kept row, `rampRow` and `fillPolygonRamp` on the level land), and
`borderKind` draws by a hash of the tile which world's material stands on it. The sea, a world's
features and World 9's patches are left out. The share is worked out once per row and kept for as long
as the plan holds. What is one thing for a whole world is carried over the pass by its own functions, each in the
two directions: `seaShare`, `layComingSea` and `withoutSea` for the sea (`TerrainPlan.seaFrom` and `seaEnd`
say from which row it lies there and where it ends), `openRows`/`isOpen` for the canyon's depth,
`liquidsAt(view, gy)` in `pools.ts` for a liquid of either neighbour, `networkInView` in `consuming.ts`
for the network. `rowAt(plan, gy)` gives the tiles of any row, past the grid as well. `relief.ts` takes the two
neighbours (`neighboursOf`) and lets the hills of one landform go over into the other's across the pass.

**Reaching the horizon** (`dev_notes/WORLDS.md` §4 is the spec, `STYLE.md`'s "Overworld path" the visual
rule). The rows past the grid repeat `farEdgeRow`, the northernmost row the corridor reaches, resolved
with the terrain plan and carried on it. They repeat it whole, terrain kind included, so the walkable
path repeats with it and a road runs on past the world's end. On the level land `drawRowBeyond` draws
them, the depth counterpart of `drawMargin`; on the kept land `buildGround` and `buildStand` build them
like any other row. They are plain squares and the far edge row's tiles are traced outlines, so the flat
ground of the nearest repeated row, its margins included, reaches `MAX_OFFSET` under the far edge row: a
corner the trace has smoothed toward the camera on the line between the two would otherwise leave a
wedge that neither covers. Under the road the foot of its bank goes on for `UNDER_ROAD` rows past the
grid, since from a hill one looks that far in under the edge. These tucks are what keep the ground closed at the grid's borders, and
`ground-sweep.mjs` (`DEVELOPMENT.md`'s "Checking the ground for holes") is the check for it. How wide
each row is painted comes from `laneClipAt(depth)`, which returns the lane offset that reaches the frame
edge at that depth: a fixed lane window cannot do this job, since the projection shrinks a tile-width
toward the vanishing point and one that fills the frame up close covers a narrowing wedge in the
distance, leaving the far screen corners on bare backdrop. `LANE_CLIP` stays the constant for *actors*,
whose visibility is a near-field question. `groundFog` runs on past the draw distance: about 0.7 at 28 tiles,
0.9 at 48 and all of it just before `COUNTRY_TILES`, and past 34 tiles it closes evenly up the screen, so there is no line where it ends.
The shaders take the same curve (`GROUND_FOG_GLSL`). So the far country arrives at the air's colour, and that colour on the skyline
is `skylineAir`, the foot of the painted sky. So the land hands off to the sky with no step to cover. The curve is gentle up close. The trace is fed `plan.ts`'s
`depthContinued` walkability (the real grid, with every row north of `farEdgeRow` carrying that row's
walkability) so no boundary curve, bank or rim light is drawn across the continuing road; `walkable`
itself is untouched, so the repeated road is scenery and the player still leaves through the goal tile.
The repeat runs in both gate states (`roadRunsOn`, true whenever `view.gate.next` names a world to run
to, so false only in World 10, which has none): the far edge row *is* the pass throat, so repeating it
runs the road on to the horizon through the gate, under the rival for as long as it stands there. The
path between two worlds is always visible; whether it can be walked is `tryMove`'s refusal of the throat
row until `isRivalDefeated()`. Anything drawing at depth goes through `projection.ts`, which applies
`CAMERA_BACK_TILES` internally -- adding the pullback again double-counts it. `projectTile` holds a
point behind the camera's plane on the frame's bottom edge; `projectStanding` and `projectInto` have no
such clamp, and the ground, its outlines and everything on it use those two.

**The route and the horizon.** What stands in the far country is on the map, and the walk
brings it closer. `farLand.ts`'s `addHorizon` returns a `Horizon`, and `OverworldScene.drawWorld` calls its
`follow(view)` on every frame with a `HorizonView`: the camera's lane from the middle of the grid, the rows
walked from the entrance, the rows left to the pass, the share of the route, the air and the clock. The
landmarks are those of this world and of the next one (`art/landmarks.ts`'s `landmarksOf`). Each has its
own row and lane and is projected with `projectTile`, the same camera that sees the ground. So the next world
grows because the player comes closer to it, and the same mountains stand there after the pass. A landmark
is one image, and `art/airPipeline.ts` mixes the colour of the air into it (`mixFarAir`, under WebGL only), which
takes it into the distance as solid as it is. `airAt` is the air over its top. Toward its foot that goes over into the
air of the land it stands on, so a mountain never stands clear over land that has gone. Its foot is on the lowest land under it (`footOf`), the painting thins out
there (`thinFoot`), and nearer land hides what is behind it. The mist is drawn by the same pipeline, and the frame shade is laid in strips that leave out
the clear middle of the picture: on a phone the area that is painted is the cost. A landmark is shown between `NEAREST` (where the rows begin) and
`FARTHEST_TILES`, and comes out of the air over the last `COMES_OVER` rows of that. The banks of mist (`MIST_BANKS`) have places on
the ground that come again every `MIST_ROWS` rows, thin at both ends.

Three things do follow the share of the route, `routeAhead` (`sky.ts`'s `routeShare`, 0 at the entrance
and 1 at the pass). None of them reads the gate: the guard closes the road and not the view.

- The next world's sky (`addNextSky`: without its sun, masked to the lower sky) fades in from 0.35 of the
  route on. World 10 has no next world, so it has neither this nor a next world's landmarks.
- `forwardHazeBlend(world, ahead)` carries the air: zero up to `HAZE_INHERIT_FROM` (0.55) of the
  route, smoothly to `HAZE_INHERIT_MAX` (0.8) at the goal row. `hazeTarget(view, biome)` is what
  every haze in the overworld reads instead of `biome.fogTarget`, and `skylineAir(view)` is the same
  for the colour on the skyline, from this world's `skyFoot` to the next one's. The blend and a
  small per-biome memo are recomputed once per frame before the view is assembled (World 9's defect
  patches put several biomes on screen at once).
- `AtmosphereView.ahead` itself, for the stars of World 7 and the next world's sky motif
  (`DISTANT_SKIES[world + 1]`, past 0.6).

**The gate's own drawing.** One record carries the forward pass to every pass that draws it:
`sky.ts`'s `GateView` (throat row, throat lane relative to the camera, half-width in tiles,
whether the rival has fallen, how much of the light beyond an open pass is shown -- `reveal`,
`sky.ts`'s `passReveal()`: zero from further than twelve rows south of the goal row,
one from `REVEAL_FULL_TILES` in, a fade between, so an open pass is something the player comes
upon rather than a beacon seen from the whole world -- and the neighbour's `Biome`), rebuilt
each frame by `OverworldScene.gateView()` and hung off `AtmosphereView`. Two consumers read
it:

- `sky.ts`'s `drawPassAperture`, called from `drawTerrain`: the light through the notch, drawn
  only when `open`, at its `reveal`. It is one fan of triangles (`APERTURE_FAN`, worked out once)
  around the point where the road goes into the skyline, from `APERTURE_H` above the line down to
  `APERTURE_DEPTH`, and its strength falls to nothing at the rim on every side. Its colour is the *next*
  world's `skyBottom` gone into the air of the skyline, and never darker than that air (`brighter`). It
  lies over the road, wherever the road has its place in the order (`landRows.ts`'s `roadOrder`).
- `roadRunsOn` (above), the repeated road, which runs whenever `next` is
  non-null, shut gate or open, and reads neither `open` nor `reveal`.

**The open place at the end of World 10.** Its geometry is `world/worldsEnd.ts`, free of Phaser, so that
`mapgen-check` reads it. The generators know nothing of it. `withEnd(map)` puts `END_ROWS` rows in front of
every map of World 10 and moves all grids and points down by as many. `openEnd(walkable, goal, state)` gives
the ground with the place `'shut'`, `'open'` or with the `'road'` that leads on to the north, and returns the
array it was given where nothing changes, because the terrain plan and the kept land are cached on it.
`endOf(gridW, goal)` is the middle of the place and how far it reaches, `inPool` and `atMap` say what
belongs to the map and what lies beside it, and `edgeOf` is the last row of the land, behind which there is the sea.

`OverworldScene.hasEnd()` says whether this land has the rows, and `endState` is settled in `init()` for the
whole visit. What it decides is where one can walk (`walkable`), whether the map is there (`endPlace`) and whether the ball is
(`gateView`'s `open`), since the save may already have the golem standing again while one leaves. The land that
is drawn is `groundSeen()`, the ground with the place open, also while the golem stands. It is one and the same
array as long as its content is, so that nothing is built again after a fight or after the golem's fall.
`plan.passRow` is the row of the pass in it, which the network and the event horizon go by, and `plan.farEdgeRow` the last
row of the land. A golem that is stood up again re-enters the world, which settles it anew, also over a map that
is kept in memory (`restoreMap` runs `openEnd` too). `scaleOfGrid` gets the height without `END_ROWS`. No wild
and no pickup is placed north of the pass (`respawnTiles` starts at the goal row).

**What lies in it** is `scenes/overworld/worldsEnd.ts`'s `WorldsEnd(scene, place)`, built once per
visit from `endPlace()` and moved by `follow(view)` in `drawWorld`: a `GroundPicture` with the map, one
`FastGraphics` for all lines, and two small images for each node and each link. They have depths from 0.7 to
0.76, over the land and under everything that stands on it. The map's picture is painted once for each route
(`mapTexture`), with the route of the player in it (`EndPlace.route`, the worlds in the order they were visited). `SIDES`
says which nodes are linked, and `linkBetween` how far a link bows out, less where the ground behind the pass is wide. A `Way` is projected once for all its lines, and only when the camera has moved
(`lay`), which also finds the points that the clearing hides from the eye (`place.level`). Whether a
world is quiet is asked on each frame (`place.fallen`), so its light goes out as soon as its golem stands.
Out of sight it all is invisible and costs nothing. A fight near the pass draws it into the arena's picture
(`ArenaPlace.end`), and with it the sea and what stands there (`ArenaPlace.sea`, `ArenaPlace.risen`). `mapLook()` says how the map shows the country,
for the one on the ground and the one in its panel.

**The way on behind it.** `endState` is `'road'` in the third epoch of either road while the edition is played, and
`'open'` before that and in the original game. The road goes on to row 1 of the grid. Row 0 stays shut, as in every
world, since a road that touches the border of the grid would be traced with an edge across it. A step past
`LAB_ROAD_ROW` calls `followPath()`, which moves the camera along the rest of the path (`PATH_MS`, as the `move` of
`changeScene`, left out under `stillness()`) and leaves through the edition's `openLastLab` on the ultraquantum road
or its `enterUltraworlds` on the original one. The Ultralab leads back with `advanceToWorld(FINAL_WORLD, 'lab')`, which puts
the player on that row, or at the pass mouth while the golem stands. At the map `confirmGate` opens `showOverlookPanel` at
once on the ultraquantum road, whose large button begins or enters the next quantum epoch through the scene's `endQuantumEpoch`, and in the third
epoch of either road calls the same two functions. All of this is there only while the golem of World 10 is fallen.

**The two shores.** `world/shore.ts` has their shapes, free of Phaser, so that `mapgen-check` reads them.
`withShore(map)` adds `SHORE_ROWS` rows south of every map of World 1, with the round place on them and the new
`start`, and moves nothing else. `southCoast(start)` and `northCoast(end)` give a `Coast`, whose `land(x, y)` is above zero on land and
about the distance to the water in tiles. Each gives the same object back while the place is the same one (`coastAt`),
since `checkTerrainPlan` compares by reference. `OverworldScene.coastHere()` chooses one and hands it to the terrain plan
(`TerrainSource.coast`), where `terrain/coast.ts`'s `CoastLine` reads it once on half tiles, as `plan.coast`. The kept rows
leave the ground out past it and lay the beach, the foam and the shallows
(`landRows.ts`). `reliefSteps` brings all of the land down to one level at the water (`CoastLine.slope`), and the sheet of the sea
ends at that level one row behind the last of the coast, so a shore that stood higher would hang over the sky.
`isShore` and `isSea` say where nothing may stand. `scaleOfGrid` gets the height without these rows, as
without `END_ROWS`. The level land of the Canvas renderer has no coast: woods stand there on both sides of the round
place. `gateAtPlayer` offers the way back of World 1 from `SHORE_END` rows south of the start tile on.

`mapState` is in the registry only and no save holds it, so a run that is loaded always makes World 1 anew and has its
shore.

**The sea** is `scenes/overworld/sea.ts`'s `Sea(scene, tones, coast)`, one `FastGraphics` painted on each frame: the sheet in
about a dozen bands, the light of the sun on it and the glints, which are found once per visit (`glintsOf`).
`seaPoint(lane, ahead, height)` gives the screen point over or under the level of the road, and `seaAir(ahead)` the
air over the water. **What costs here is each change of the program of the card**, and not the triangles. So the sea is
drawn by the program of its neighbours (`art/airPipeline.ts`'s `inAir`). At the north shore that is the one of the picture of
what stands in the sea, and `skyGfx` is an ordinary `FastGraphics` in it too (`WorldLook.plainLayer` on the
ultraquantum road), so these layers, the sea and the picture are one batch. They come before `farGfx`, since all of the land lies
nearer than that sea. At the south shore it is the one of the
landmarks on the horizon, which come right before. The path is drawn after the land and the air over it and before
`standingGfx`, which has the ball of the last world. Keep this order when something is added there.

**What rises from it** is `ultraquantum/risen.ts`'s `Risen(scene, place)`, made by `OverworldScene.addRisen()` in the
edition alone. Its picture is painted once per epoch as far as it stands out of the water (`mountain.ts`'s `paintMountain`, or
`labHouse.ts`'s `paintWholeHouse`), with its reflection, kept between visits (`keepPicture`), and shown by a frame
cut to what is painted. `follow` takes the share of the route that is walked, and how much of it one sees goes by that and not by the
distance, so it comes out of the mist over the same part of the walk in every size of the world. The path is worked out once in tiles as a list of `Piece`s and projected when the camera
moves. `RISEN_ROWS` is how far behind the map it stands.

**Taking hold of it.** `OverworldScene.mapZone` is a screen-sized Zone at `MAP_ZONE_DEPTH`, under every
prompt and panel in the input order. `updateMapZone()` enables it only while the prompt
would show at the map (`gateAtPlayer() === 'map'`, no dialogue, not mid-step), with the map's four
corners on the screen as its polygon (`WorldsEnd.corners()`), so the map
is clickable exactly where the prompt is offered. Its `pointerdown` is `confirmGate()`, as for the
prompt.

What opens there is a band (`scenes/panels/mapBand.ts`'s `showMapBand(scene, { title, body, buttons, plate })`): a
panel that is laid out into the room over the map in the ground, which `OverworldScene.mapTop()` gives, with the first
button as the large one, and with further pages for a text that is too long. `showFinalePanel` is one, and its large button
opens another, `showOverlookPanel` (`scenes/panels/overlook.ts`). That one asks `epochStanding` or `quantumStanding`
for its title, its text and the way `onward`, and puts "Set a rival up again" and "Step back" beside it. Its quiet button
opens `showRivalsPage`, a list+detail panel
over `buildQumatuomiMap`, where `resetRival` deletes that world's `rivalDefeated`
entry and persists. No other state is touched, so everything that reads `rivalDefeated` -- the
rival standing in the pass, the shut goal row, the Story station's pass and release chapters, the Lab door's
frontier (`HubScene.highestUnlockedWorld`) -- sees that world as not yet beaten. Resetting the
rival of the world the panel is open in (only ever World 10's) leaves through
`advanceToWorld(world, 'goal')`, which rebuilds the scene with the rival standing and the player
at the pass mouth; any other world re-renders the panel in place. `epochStanding`
says how many rivals have fallen and what the next
epoch does (`epochSummary`, composed from `data/balance.ts`'s epoch tables so the text cannot
drift from the numbers; in Superposition Mode it says that the opponents' stats are level with the
player's, since `superpositionEnemyStats` stops there and the multiplier says nothing), and once `canBeginNextEpoch(registry)` holds (`data/epochs.ts`) it
offers "Begin Epoch N+1", whose `beginEpoch` calls `beginNextEpoch`, persists, and leaves through
`advanceToWorld(1)`: the new epoch starts in World 1. On an epoch below the highest unlocked it
offers "Go to Epoch N+1", whatever stands, whose `goToEpoch` calls `switchEpoch`, persists and leaves the same way, and takes
none of Bloch's price. With a rival of the latest epoch standing `onward` leads to the page of the rivals, on the
first one that stands.

**The star network (`art/stars.ts`).** Worlds 7-10 share one sky that assembles a network across
them (WORLDS.md section 1's "The stars"). `drawStarNetwork` is called from `drawSkyLife` (and from
`BattleScene.drawBackground`, for the arena's sky at the same stage, frozen at
`FROZEN_NOW`) directly rather than through `OVERHEAD_SKIES`, because it has to be painted *under*
the mist on the skyline: a star low in the frame is seen through more air than one high up, which is
what lets the field use the whole sky. The points are a scattered triangular lattice (`COLS`, `ROWS`,
`SCATTER`, `nodeAt`) that repeats beyond the frame, so `StarSky.x0/x1/top` can ask for any larger
sky (the arena's overscan). `FIRST_LINKS` is a table of lattice sites, the finished links are the
neighbours but for a hashed `LEFT_OUT` share, and nothing is ever rolled -- the World 10 sky has
to be the World 7 sky finished -- and the stage is read
straight off the world number: in World 7 the points come out with the dusk (`StarSky.out`, from
0.45 of the route on, and none in its arena), links from World 8, occluding cloud in World 9 only,
the full set plus haloed nodes in World 10. The third finale stage draws it a second time over the baked one at full
light (`art/quantumReach.ts`).

**The painted sky and the landmarks.** `art/skyPainting.ts`'s `paintSky(ctx, frame)` paints one
world's sky into a canvas 2D context, at any skyline and width: the
overworld's through `farLand.ts`'s `addPainting`, the arena's through `BattleScene.arenaPainting`,
which also asks for its own place for the sun (`sunX`). Both paint it on a canvas the browser keeps on
the GPU (`onGpu`) and again after a lost context. `LOOKS[world]`
is the sky as data: its ramp, a sun, a glow on the skyline, cumulus or a deck.
`skyFoot(world)` is the colour the finished sky has on the skyline, which everything distant ends
in. `art/landmarks.ts` paints the large things that stand on the land and are seen from far away, the
surround at the size of a mountain: its `LOOKS` has one painter per `wallTheme`, `paintLandmark` draws one
of four variants, and `landmarksOf(world, theme, cols, rows)` says where they stand. World 9 has one more, the
great volcano (`GREAT`, drawn by `greatVolcano`), which stands `beyond` the end of its world, so `addHorizon` shows it in
World 10 too. It gives light of its own and takes less of the air (`LIT_THROUGH`). The places are a fact
of the world, the same in every session and seen from both sides of a pass. Nothing stands nearer to the
road than `OPEN` tiles, so a landmark leaves the frame by its side before the walk reaches its row.
Skies and landmarks are painted when a scene opens, so they may use soft gradients and as many strokes as
they like, and they draw from seeded generators so a world has one sky. A sky's texture is made at up to
two texels per game pixel and freed with its image; the landmarks' textures stay while their world or its
neighbour is played, and `addHorizon` removes the others.

**What moves on a skyline** lives in `art/horizons.ts`, drawn by `drawSkyMotifs` behind the landmarks.
`DISTANT_SKIES[w]` is the *neighbour's* motif near the pass (the Storm Flats' arc-flashes).
The Storm Flats' own storm is no sky motif: overhead it is an event that lands, so it is drawn with the terrain
it strikes (`drawStormStrikes` in `terrain/materials/charged.ts`, called at the end of `drawTerrain`,
since a bolt has to be painted over the air it crosses, and it reads the terrain
plan so it can only ever land on an impassable tile, the far edge row standing in for the repeated
rows past it; the tile is kept per strike slot in `struck`, keyed on the strike's cycle and the
plan). The Vortex Glacier's pits are the other feature drawn as a pass of their own rather than per
tile: `terrain/materials/ice.ts`'s `drawVortices(view, due)` draws each vortex whole, because one spanning
every tile of its disc would break at every seam if
each tile drew its own piece. On the kept land `due` picks the pits whose near rim lies on the row being
drawn, so the land in front of a pit still hides it. It walks
the plan's `features` (each surviving core with its radius, which can be a fraction of a tile, so whoever goes over the tiles of a disc takes its floor), skips a pit past `VORTEX_MAX_DEPTH`,
wholly behind the camera or beside the frame, and generates every point on the ground plane in tiles around the core,
projected with `projectTile` -- so the bowl, the ring, the four spiralling arms and the glowing
core foreshorten with the pit and stand still in the world. A point behind the camera plane is
clipped to it (`NEAR_EPS`), and a stroke is broken wherever two consecutive points were clipped
(`tracePath`), so a pit the player walks past never draws a line along the bottom of the frame. The
arms turn at a constant rate (`ROTATION_MS`) in one sense for every pit, and the core's glow pulses
slowly (`PULSE_MS`).

**Off-path terrain materials.** One module per material under `scenes/overworld/terrain/materials/`,
the same "one file per thing" convention the guardian avatars follow, reached through `index.ts`'s
`TERRAIN_MATERIALS` table keyed by `OffPathKind`. A `TerrainMaterial` has a `flat` part (what lies
on the tile's ground), a `standing` part (what rises off it) and a `cast` part (the shadow that
throws), any of which may be absent. Every impassable tile is ground in
its biome's own off-path color; its material decides what is laid and stood on that fill, while the
step at the road's edge says "you cannot walk here" in every world alike. The other fields tell the kept
land how a part can be built once:

- `upright` and `uprightCast`: the part is a picture that stands on the points it asks `standingPoint`
  for, the same wherever across the frame it is, so `landRows.ts` can record it. Most standing parts are.
- `solid`: the part as a `Block` with its corners on the ground, for an object that lies over its whole
  tile and never moves (the Restless Coast's rock). It then belongs to the land at every distance.
- `castInAir`: what is cast has a colour of its own (an islet and its mirror image), so it goes into the
  air and does not fade like a shadow.
- `flatKept`: what of the flat part never moves (the Screened Lakes' glints). The rest of `flat` is drawn on
  every frame, only above the depth scale `flatFrom` and only on the tiles that `flatOn` names. How
  far ahead `paint.ts` looks for it (`flatReach`) follows from the materials of the world and of its two
  neighbours, and from the water of the coast where the map has any, which is how the ripples reach World 10
  when it mirrors World 6.

An accent receives an
`AccentTile` -- the tile's projected outline for a full-tile wash, its screen centre and depth
scale, its own grid coordinates, where its centre lies on the ground plane under the camera
(`lane`/`ahead`), whether it is a feature core, whether it is dry land in a world of liquid (`dry`), the
air at its distance (`depth`, `haze`), the
detail-pass falloff, the player's crystal colour and the scene clock -- which `paint.ts` and
`landRows.ts` build only for a material that actually draws, so a bare-ground tile costs nothing beyond
its fill. `rock.ts` is exactly that case and maps to `null`; no world carries it at the moment.

**Three surrounds are one thing and not a tile's accent**, so they are drawn in passes of their own
from geometry worked out once per plan:

- `pools.ts`, the liquids of Worlds 4, 5 and 9 (`FLOOD`, `MELT`, `LAVA`, picked by `liquidOf(wallTheme)`).
  The liquid is the ground's own colour. What varies on it are the parts of one smooth landscape
  function above a few levels, whose outlines are contour lines that cross tiles freely; the
  landscape falls to zero at every shore, toward the border country and where the land rises out of the
  liquid (`underShore`). `coversOf` keeps what each
  level covers of each tile, at a coarse and a fine sampling, for as long as the plan holds. The kept land
  takes these shapes through `eachPool`. On the level land `drawPoolRow` draws a run of tiles covered whole
  as one strip, runs the colour through a row only
  where it is taller than `RAMP_ROW_PX`, and shows the finest levels only on tiles wider than the
  liquid's `finePx`. `drawAdrift` is what moves on it: crust and floes within `PLATE_ROWS`, rain rings within `RAIN_ROWS`
  (half of it on a neighbour's liquid), coming in over three rows (`seenOn`), both on tiles with the liquid on every side. `isDry(view, gx, gy)` says whether a tile
  is land, an island of the flood or a rise above the water.
- `sea.ts`, the swells of World 6: one travelling wave for all of the water (`WAVELENGTH`,
  `PERIOD_MS`, a steep `FRONT`), drawn crest by crest as gradient strips along rows that lie closer
  together near the camera. `drawSwells(view)` returns a function that draws one row of tiles, called from
  the farthest on, so the beach hides the water behind it. The shoreline it follows is smoothed once per
  plan (`shoreOf`), and the wash on the sand uses the bank's own faces.
- `canyon.ts`, World 7's rock: islands, bridges, pillars and arches. `drawCanyonFloor` comes before all of
  the ground. `rockOfRow` gives the rock of one row as triangles in tiles, with the
  same faces at every distance. Far off a face is the mean of its strata, and the strata come out of it on the way
  there (`STRATA_TILES`): as the rock itself on the kept land (`RockInk.whole`), and as a layer over the face on the level land
  (`RockInk.strata`). The pillars of a row that can meet on the screen each have a place of their own in the order, the
  farther one first (`inOrder`), so that none of them covers a part of a nearer one. `LandLayer.addLand`'s `deep` keeps that order
  where the rock is still coming out of the air. The kept land stores the triangles, and on the level land `drawCanyonRock` draws them on every frame,
  at the row where the canyon ends; the ground sweep leaves the impassable tiles open. The rock ends
  `CANYON_END_ROWS` past the pass at the far wall, on the next world's shore (`farWall`), which leaves
  the road free where it runs on.

What several materials share has a module of its own: `crag.ts` (a few leaning blocks with a lit and
a dark face, in three stones: World 5's ice, World 9's basalt, World 4's slate), `heath.ts` (the
grass and dead trees on World 4's islands and on the land around its flood, where `AccentTile.dry` holds)
and `bog.ts` (the moments with their screening rings, the reflection, the reeds and the mist, which
`lakes.ts` draws with its islets).

`consuming.ts` (the Devouring Mirror) has no per-tile part in the table, because its surround is one
connected network and a link between two tiles belongs to neither. `drawGroundNetwork(view)`, called
from `drawTerrain`, draws the nodes, weighted links, activation pulses and sparks from a graph built
once per `TerrainPlan` (`graphFor`, a `WeakMap` keyed on the plan; nodes on impassable tiles by a
per-tile hash with density rising toward the pass, `featureCore` tiles and lone tiles in the road always
nodes, links never crossing the corridor). The graph is built in steps (`networkSteps`), so that an arena has it ahead. It reaches `sideMargin()` lanes past the grid's sides,
the lanes `laneClipAt` shows at the network's last row, and each frame projects only the nodes a row's
own lane window can use and draws only the links and discs that touch the frame. Nodes are placed with
`projectStanding` and lifted by `riseAt`, so they lie on the hills and leave by the bottom edge with
their ground; a row stays in the window `ROWS_BEHIND` rows for its links' sake, and a trunk fades over
`TRUNK_FADE_PX` as its node sinks below the frame. `drawEventHorizon(view)`, called at the end of
`drawTerrain` like `drawStormStrikes`, draws the black hole behind the pass and the trunk links running
up into it; `eventHorizonAt(view)` reports where it hangs (null in the arena, past the reveal distance and once
the gate is open); `drawReflectionNet` draws the player-shaped network that
`OverworldScene.placeMirrorGhost` clips to the avatar's silhouette every frame, through the exported
`drawNetDisc(g, x, y, r, alpha, color, now, ground?)` core that `art/modelOfYou.ts` and `art/quantumAdapted.ts`
draw the finale's later forms with (a geometry mask drawn by `art/crystals.ts`'s
`drawCrystalSilhouette`, built by `buildMirrorGhost` in `create()` and again from
`refreshPlayerCrystal`). The network thins nodes with depth, each of them over a stretch (`NetNode.there`), and pushes a fill/line style only when it
changes, since `scripts/perf-check.mjs` counts style calls as draw ops against World 10's budget.

`coast.ts` (the Restless Coast) is one module drawing two surrounds, told apart by the tile's region tint:
`world/generators/world6.ts` writes `SEA_TINT` on every tile seaward of the beach (its `isSeaTint` reads
it back) and nothing on the rock, and its `finishWorld6Map`, the shape's `finish`, settles that against
the finished grid, so the impassable ground on the sea side of the way, the lagoons included, is
water and no walkable tile carries the tint. The rock is a boulder per tile (`boulder`: the tile's
outline pulled in toward its centre by a per-corner amount, lifted by its own height with front faces
dropped to the ground), shaded by `sublattice`, with the domain wall a crack along the tile edge where
`domainParity` changes. `coastRock` gives the same boulder as a `Block` for the kept land, and
`hasCoastMark` names the tiles that have anything flat there, the sea and the rocks beside a wall. The sea is
one blue with ripples near the camera, and the swells are laid over all of it at once (`sea.ts`).

Three of those fields are the ones a new material most often gets wrong. **Grid coordinates**, not
screen ones, are what make a feature stand still in the world: anything anchored to the map (the Broken
Coast's checkerboard keeping each boulder on its sublattice up to the domain wall, the Vortex Glacier's
pits) must derive its geometry from `gx`/`gy`, since a feature phased off `cx`/`cy` swims across the
ground as the camera moves. For an object that is recorded, `gx`/`gy` are those of its variety and not
of its tile, so the wind takes its phase from `windPhase`. **`haze` and `depth`** are how a material
recedes into the same air as the ground under it; ignoring them stands a world's palette straight up
against the mist at the last row drawn. A recording is made with both at zero, since the card adds the
air. And **`detail`** fades over the last stretch before accents stop being drawn at all, which is what
keeps a material from ending on a visible line across the middle distance -- most obvious with trees,
where the cutoff otherwise reads as the wood being mown flat at a fixed range.

**Everything on a tile lies on a ground point.** `cx`/`cy`/`s` are the tile's own centre on the
ground, projected with no clamp at the camera's plane (`projection.ts`'s `projectStanding`), and the
scale there. A flat mark drawn about them (a crack, a light on the water, a scar) therefore lies on
one point of the ground and leaves the frame by the bottom edge with it. An offset from the centre in
screen pixels is a different distance on the ground at
every depth, since a tile's width on screen goes as the scale and its depth as the scale squared, so
whatever is thrown off the centre (the Screened Lakes' glint, every standing object) adds its throw
in tiles and projects that point instead. Everything that rises off a tile is a material's
`standing` part and is placed through `terrain/standing.ts`. `AccentTile.lane`/`ahead` give the
tile's centre on the ground plane relative to the camera, in tiles (the arguments of `projectTile`);
`standingPoint(tile, dLane, dNear, reach)` adds the object's own offset in tiles (under half a tile either
way, so the object stays on its own tile), projects that one point and, once `setStandingOnLand` is on,
lifts it by the height of the land there. The object's x, its foot and its size
all come from that projection, so it moves on screen exactly as the ground under it does, at every
distance and on past the bottom edge. The same call tells the recorder which ground point the triangles
that follow stand on (`eachStandingPoint`), so an `upright` material has to ask for its point before it
draws, and `swaying(share)` before that says how far the wind moves the top. On a tile at the walkable
boundary part of the square is road,
so `standingPoint` draws a thrown object back toward the middle of the tile's traced outline until
its foot, and the `reach` the material passes to either side of it, lie on the tile's own ground; an
object at the tile's centre, a palm on its lattice, is never moved. The standing parts are the
Mean Fields' trees and bushes, the Periodic Desert's palms, the Winding Borders' boulders and slabs
(each piece on a point of its own), the heath and the crags, the Restless Coast's rock, and the lakes'
islets and reeds. A boulder is built on its tile's whole outline
rather than on one point, so on the level land `coast.ts` projects the outline itself
(`AccentTile.outline` is the traced outline in grid coordinates on a boundary tile, null for a plain
quad) and lifts each corner of the top by the rock's height at that corner's own scale.

`paint.ts`'s `drawAccent` hands a tile to its material. The flat part is held until the ground under it is
down (`drawFlats`), and the standing part until what lies on the ground is down as well (`drawStanding`),
since a crown, a boulder's lifted top or a rock
reaches over the tiles beside its own, whose ground painted afterwards would cut it along the
tile's edge. On the kept land this goes row by row, and only for what the graphics card does not have:
the flat marks and the objects nearer than `NEAR_TILES`. On the level land it is the whole frame at once,
every cast shadow and then every object from the farthest
row to the nearest, and beyond `ALL_STAND_TILES` only a share of the objects is drawn, fewer the farther
off and each coming in over a row or two (`thinned`); the palms are left out of that, since a lattice with holes is no lattice.

The sweep runs `PAST_CAMERA_ROWS` (3) rows behind the player's own, and for what stands on the land up to
`PAST_CAMERA_TILES` (3.7), which is just before the camera's eye. The ground of a level row leaves the
frame about a row and a half back, but a tree or a palm beside the
player has its foot below the frame and its top inside it, and land that stands higher than the player
stays in view longer. Those rows are projected like all the others and end below the frame. Each standing
draw drops its object once none of it is in the frame (`outOfFrame`: below the bottom edge or past
either side). Something that stands but is drawn in a material's flat part lies under the bank and
is removed with its tile's ground, while still in view, so a new standing object belongs in its
material's `standing` part.

**In front of the player's crystal.** A tall object whose foot is nearer the camera than the crystal's
own ground point stands in front of the crystal. `standing.ts`'s `standingLayer(g, foot, halfWidth,
top)` is what a tall standing draw asks for its layer (the trees, the palms, the crags, the heath, the
islets, the reeds; boulders and drums are too low to reach the crystal from behind it). It returns the
standing layer it was handed, or `TerrainView.front` (`OverworldScene.frontGfx`, a second per-frame
layer one depth over the avatar, cleared with the ground) for an object that is nearer than the crystal
while its box crosses the crystal's (`TerrainView.avatar`, null while the crystal is not shown), or null
for an object with none of it in the frame. What is nearer is judged on the level plane, where lower on
screen is nearer whatever the land does. It also sets `standingAlpha`, which every fill and stroke of
the object multiplies its alpha by: 1 on the standing layer, falling to 0.4 as the object comes squarely
in front of the crystal, so the depth reads right and the crystal stays in view. The strength is
continuous in how far nearer the foot is and in how far the two boxes overlap, and both are zero where
the object changes layer, so the change of layer is at full strength and only the pixels the object
shares with the crystal change hands.

`art/trees.ts` holds the Mean Fields' tree sprite, drawn by that world's `forest` material, whose trees
also stand in the border country of World 2: a trunk, a shaded mass and the three-lobe crown over it, filled as
one fused outline, at every distance, and the light on the crown with `getsSolid`. `art/palms.ts` draws the
palm the same way, with its trunk in fewer pieces far off (`TRUNK`), since it bends little enough for that. The palm's
shadow is projected corner by corner, so its material says `uprightCast: 'lies'` and the recording keeps every corner
as a point of the ground (`projection.ts`'s `groundAt`).

Adding a material means adding a module and a
table entry, with its flat, standing and cast parts, plus the `wallTheme` in `art/biomes.ts`, the
matching `TerrainKind` in `terrain/types.ts`, its bank in `bank.ts`, its landform in `relief.ts`
(`LANDFORMS`) and what stands on its horizon in `art/landmarks.ts` (`LOOKS`). The type checker asks for
each of the last three, and nothing in the paint pass itself changes, so two people can add two
materials without touching the same module.

**Ground motifs.** `terrain/decoration.ts`'s `decorateTile` holds one floor motif per world --
the Periodic Desert's sublattice mosaic, the Storm Flats' orbit rings, the Restless Coast's spin-wave
ripples, and the rest. Whether the walkable floor draws any of them is a single default-off
switch in that file, `GROUND_MOTIFS_ENABLED`; with
it off the route is one flat colour in every world (`STYLE.md`'s "Overworld path"). The motifs
and the `flowerMap`/`TerrainTile.decorate` plumbing that feeds them stay wired, but the switch is read at
one call site, `drawRow` in `terrain/paint.ts`, which draws the level land only. Showing them on the kept
land needs a call in `landRows.ts` as well.

**Ellipse tessellation.** Phaser draws an ellipse as a polygon and takes 32 points for it at any
size, so a shape a few pixels across costs the same ~100 graphics commands as one filling the
frame, and what the terrain draws on every frame has ellipses on every tile. `art/shapes.ts`'s
`ellipseSteps(width, height)` supplies the point count instead, bucketed by the shape's own
on-screen size against a sub-pixel error budget (for an n-gon on a radius-r ellipse the widest
gap to the true curve is `r*(1 - cos(PI/n))`). The buckets are discrete deliberately: a count
that slid continuously with distance would re-tessellate a silhouette every frame the player
moves, and an edge that re-cuts itself each frame crawls. Every per-tile ellipse in the terrain
pass is filled through `fillOval(g, x, y, w, h)`, which takes its point count from it -- `art/
trees.ts`'s crowns, the cast shadows, the lakes' moments, `materials/consuming.ts` and
`materials/charged.ts`'s strike pools -- and any new one should. (`materials/ice.ts` draws no
ellipses: a vortex's discs and rings are polygons of ground points projected one by one, at a
fixed `CIRCLE_STEPS`, since a circle on the ground is not an ellipse on screen once it is wide
enough for the projection to bend it.)

`fillDot(g, x, y, r)` is the same budget for a filled circle, drawn as a fan with no
triangulator behind it. Every per-frame circle uses it -- the lakes' moments and counter-lights,
the star network, the passive halos, the reflection's nodes, and the attack and ultimate
effects. A live rounded rect goes through `fillRoundedRect(g, ...)`/`strokeRoundedRect(g, ...)`,
a quarter of `ellipseSteps`' count per corner: the battle nameplates (`scenes/battle/hud.ts`)
and Landau's ladder (`art/landau.ts`).

**Arc tessellation.** Phaser's WebGL renderer expands every `arc` of a Graphics into a hundred
points whatever its radius or sweep, and gives a `circle` shape (`Phaser.GameObjects.Arc`) a
hundred segments. `art/arcs.ts` is the one rule that replaces that count under WebGL: the
fewest segments within `0.05` px of the true circle, between eight and a hundred for a full
turn. `installGraphicsArcs()` (in `main.ts`) makes a Graphics' `arc` lay its points down as
`lineTo`s at that count, which covers `fillCircle`, `strokeCircle` and Phaser's rounded rects
and is what Phaser's renderer does with an arc command at its own count: the first point opens
a subpath where none is open and continues the open one otherwise. `FastGraphics.arc` and
`shapes.ts`'s `installArcSteps` (circle shapes without a `setIterations` of their own) and
`strokeArc` read the same rule, so the same call is the same polygon whatever it is drawn into.
So an avatar or an icon is built from circles as before and needs no helper. An arc laid down
while the line width set since the last `clear` is over 2 (`ARC_THICK_STROKE`) keeps Phaser's
hundred points: a thick stroke carries a triangle over every join, which shows as a spoke
wherever the stroke is translucent, and a hundred of them read as an even tone where twenty do
not. Under the Canvas renderer an arc stays an arc, and `?vectors=phaser` leaves Phaser's count
in place. A shape
that sets its own count keeps it: the battle's turn-preview rings set
`setIterations(1 / ellipseSteps(d, d))`.

**Filled shapes and the triangulator.** Phaser runs every filled *path* through earcut on each frame the
shape renders, so every fill in the paint pass says what it already knows about its own triangles.
`fillPolygon(g, pts)` short-circuits the four-point case, such as a tile's plain square, into two
`fillTriangle` calls. A traced tile outline and each strip of the ground beyond a seam carry their own
triangulation (`terrain/paint.ts`'s `projectContour`, which attaches `TriangulatedPoints.tris`): worked
out once in tile space by `triangulate(pts)` and kept per outline for as long as the plan holds it, it
stays a triangulation of the projected shape because the ground projection carries straight lines to
straight lines everywhere in front of the camera's eye, and no row of the sweep reaches behind it. The
projected points are kept per outline too and written over on each frame, so nothing may hold one past
the frame it was drawn in. The kept rows take the same triangles when they are built. `triangulate`
returns null for any polygon that crosses itself or that its triangles do not cover exactly, since only
for a simple polygon does every triangulation fill the same pixels. A strip whose two offset edges cross
at a tight turn is such a polygon, and it keeps the triangulator's answer in tile space (`earcut(pts)`):
asked again on every frame, the answer changes with the camera and the strip flickers. `art/trees.ts`'s
crown outline carries its triangulation the same way, one per point count, and `fillPlacedPolygon(g,
outline, x, y, scale)` writes those triangles straight from the stored outline, moved and scaled, so a
crown builds no point list of its own. A shape that is convex by construction is a fan (`fillConvex`):
every `fillOval`/`fillDot`, and `materials/deadFloor.ts`'s rubble, whose outline turns the same way at
every lean. A shape whose every corner is seen from its middle is a fan about that middle (`fillStar`,
which checks it and falls back on `fillPolygon`): the Restless Coast's boulders, whose corners are each
pulled along their own ray. `FastGraphics.fillCircle` is a fan over the arc's own points. All of these
apply under WebGL only; a Canvas frame fills the shape as a path, since the 2D context has no
triangulator to save and antialiases a shared triangle edge from both sides, which leaves a hairline
through any translucent fill split in two. An opaque fill may take its triangles there too
(`fillPolygon`'s `opaque`, which the ground's tiles pass), because `art/canvasRenderer.ts` seals opaque
triangles, flat and gradient ones, by growing them half a pixel. Two further rules follow from the same
machinery: a path that touches itself sends earcut down a recovery path quadratic in its point count, so
a ribbon whose two edges can meet is painted as a strip of quads rather than as one outline; and a long
vertical ramp is drawn as a few gradient-filled bands (`fillVerticalFade`) rather than a rect per
scanline, since Phaser interpolates colour and alpha across a rect's corners.

**Overworld depth layering.** `OverworldScene`'s corridor is a fixed stack of Phaser depths. At the
default depth 0, in the order they are added: the painted sky and the next world's over it, `farGfx`
(the stars, the sky motifs, the backdrop of the land and the country past the rows), the landmarks and their mist
(`horizon`, over `groundAir` where there is one), the sea in World 1 (`sea`), `worldGfx` (the land, a `LandLayer` where the graphics card can keep it, see
"Overworld terrain rendering" above), the picture of the air over the ground (`groundAir`, only where
`worldGfx` is a plain Graphics) and `standingGfx`, for the strikes and the event horizon and, on the
level land, for what stands on the ground. In World 10 the stars, the sea
and the picture of what stands in it (`skyGfx`, `sea`, `risen`) come before `farGfx`. Above them: every `WorldSprite` body (qumatessence,
wild-encounter crystal, guardian, boss, door) at 30 minus its distance ahead, with its name label half a
step over it ("Depth sort" above); the player's own crystal container at a fixed 40 (`PLAYER_DEPTH`);
`frontGfx` at 41 (`FRONT_LAYER_DEPTH`); corner HUD text at 50; and every dialogue/panel container at
100. The shade at the frame's corners (45) lies over the actors and under the
HUD. Every actor stands over the land and over what a material stands on it, with one exception. The
player's crystal is always at the same place on screen, so a tall object that stands nearer the camera
than the crystal and crosses it is drawn into `frontGfx`, over the crystal and see-through ("In front of
the player's crystal" above). The other actors keep the simple rule: a wild crystal or a guardian is
always over the terrain, also over a tree or a hill that stands nearer the camera than it does.

### Epochs

The post-game axis (DESIGN.md §2/§3/§6). Everything about it is in four places:

- **`data/balance.ts`** (Phaser-free): the `Epoch` type, `MAX_EPOCH`/`DEFAULT_EPOCH`,
  `clampEpoch`, and one table per effect behind an accessor -- `epochStatMultiplier`,
  `epochHpMultiplier`, `epochStakeMultiplier`, `rivalAnalyticChance`/`rivalsThrowAnalytic`,
  `QUANTUM_ULTIMATE_EPOCH`/`QUANTUM_ULTIMATE_CHANCE`, and `QUANTUM_STAGE_HP_MULTIPLIER`, which
  `finaleStageHp` applies to the third stage's bar from that epoch. `wildHpForWorld`, `rivalHpForWorld`,
  `finaleStageHp` and `battleStakeForWorld` each take the epoch as a trailing argument that
  defaults to 1, so a call that leaves it off reads the player's own bar or the Epoch-1 value.
  `ANALYTIC_CORRECT_MULTIPLIER`/`ANALYTIC_WRONG_MULTIPLIER` live here too, shared by the
  player's question and the rival's roll.
- **`data/epochs.ts`**: the state. `rivalDefeated` and `visitedWorlds` in the registry are
  always the *current* epoch's, so no reader of either knows epochs exist; every other
  epoch's pair waits in `epochProgress` (`EpochProgressMap`, keyed by epoch), and
  `epochUnlocked` is the highest epoch ever begun. `getEpoch`/`getEpochUnlocked` read the two
  numbers, and with `superpositionMode` set the second is always `MAX_EPOCH`;
  `epochProgressOf(registry, epoch)` returns one epoch's pair, live or stashed;
  `allRivalsFallen(registry, epoch?)` checks every key of `WORLD_NAMES`;
  `finishedStory()` is the state after all three epochs, which a save of Superposition Mode is
  born with (`defaultSave(true)`), and `clearedProgress()` one epoch of it;
  `wasEpochCleared(registry, epoch)` also counts an epoch in which a rival was stood up again
  afterwards (`keepClearedEpoch` writes the highest one into `clearedEpoch`, before
  `overlook.ts` stands the rival up);
  `everVisitedWorlds(registry)` is the union over epochs, which is what the question pools
  read (`BattleScene.showAnalyticQuestion`, Feynman's streak) so a topic once met stays
  askable. `switchEpoch(registry, target)` stashes the current pair, loads the target's and
  drops `mapState`; `canBeginNextEpoch`/`beginNextEpoch` raise `epochUnlocked` and switch onto
  the untouched new epoch. None of them persists; the caller does.
- **`BattleScene`**: `create()` reads the epoch once into `this.epoch` and uses it for the
  stat multiplier and the opponent's bar; `endBattle` for the stake; `opponentAction()` for
  what a rival throws. There, from Epoch 2, a rival fight other than finale stage 2 rolls
  uniformly over its pool plus `ANALYTIC_MOVE_IDS`, and stage 3 at `QUANTUM_ULTIMATE_EPOCH`
  first rolls `QUANTUM_ULTIMATE_CHANCE` for an Ultimate, which at 1 is every slot. A quiz-gated pick goes through the
  local `tuned()`, which takes the class of a random move of that same (already filtered)
  pool as `carrying` and builds the name from `quasiparticleLabel` + `moveShapeName`, prefixed
  "Decohered" when the source move is in `GOLEM_MOVE_IDS`. `resolveHit` reads `carrying` for
  the mismatch and screening checks and the effect's class, `name` for the log, and adds the
  "double damage"/"half damage" clause for a rival's Analytic move, and none at a multiplier of 1. Those ids are never in a
  `moves` array (`data/integrity.ts`).
- **`scenes/panels/overlook.ts`** begins the next epoch or goes to it (see "Taking hold of it" under the overlook)
  and **`scenes/panels/bloch.ts`** moves between unlocked ones: `showBlochHub` reads
  `scene.blochEpoch` (a `GuardianPanelHost` field, reset with `blochPreview`) as the epoch
  whose reached worlds it lists, draws one numbered tab per unlocked epoch at the head of the
  left column when there is more than one (a tab click sets `blochEpoch` and rebuilds the
  panel), and `travelTo` calls `switchEpoch` before `advanceToWorld` when the destination is
  in another epoch. `OverworldScene.showFinalePanel` swaps in `afterStoryFor(epoch, length)`
  when `epoch >= 2 && wasEpochCleared`.

`TitleScene.loadIntoRegistry` seeds the three registry keys and `OverworldScene`'s
bare-registry fallback sets them beside `rivalDefeated`. `OverworldScene.create` draws the
"Epoch N of 3" line under the world label once a second epoch is unlocked. `scripts/balance-sim.mjs` reads the same tables for
its post-game pass, and `scripts/component-check.mjs`'s `testBeginEpoch` drives the button.

## World progression

`HubScene.highestUnlockedWorld()` walks `rivalDefeated` from world 1 until it finds a world not
yet beaten, capped at `BUILT_WORLDS`'s own max (10) so beating World 10's rival and returning to
the Hub before the finale panel fires re-enters World 10 rather than a nonexistent World 11. It
is the Lab door's Story-Mode fallback only, for a save with no `mapState` to resume; the door's
first choice is wherever the player actually left from (`doorTarget()`), on both roads of the edition.
`OverworldScene.crossPass()`/`advanceToWorld(this.world + 1)` likewise
compute the next world rather than hardcoding it. `advanceToWorld`'s second param, `enterFrom:
'start' | 'goal' | 'lab'` (default `'start'`), is what the world-door feature (above) uses to land the
player on the destination's `goalTile` instead of its `startTile`, and `'lab'` is the way back from the Ultralab -- every other caller
(`showBlochHub`'s own confirm button, `showStoryBeat`'s "Onward") omits it and gets the ordinary
south-edge spawn. `BUILT_WORLDS = [1, 2, 3, 4, 5, 6, 7, 8, 9,
10]` is the single source of truth for "worlds with a walkable map," used by Bloch's own
destination table (every row in the table is a `BUILT_WORLDS` entry, `???`-masked until
discovered -- see "Bloch in the overworld," STYLE.md) and, in Superposition Mode, the list every
world gets
pre-marked visited against -- `OverworldScene.applySuperpositionLeveling`); extend it (plus
a biome entry in `art/biomes.ts`) together if a future world is ever added past 10.
`OverworldScene.recordVisit()`/`getVisitedWorlds()` track registry/save key `visitedWorlds`
(distinct from `rivalDefeated` -- you can visit a world without beating its rival), written
once per world the first time that world's scene is created.

**Long authored prose is fitted to the canvas, never assumed to fit.** `data/worldLore.ts`'s
`WORLD_LORE`, `data/story.ts`'s `STORY_BEATS` and `data/tutorial.ts`'s `TUTORIAL_TIPS` are
authored copy whose length varies a lot per entry, so their panels size themselves to the
text rather than the other way round. `ui/text.ts`'s **`fitProseToBudget(text, paragraphs,
budget, minPx = 9)`** is the one implementation of that: it drops trailing paragraphs (which
the caller continues on a further screen, keeping what the reader does see at full size),
then shrinks the font to an absolute px floor once a single paragraph is all that's left.
The floor is absolute rather than a base size the caller's `fontScale` is re-applied to, so
it stays a real floor at every `FONT_SCALE_PRESETS` setting.

Its callers measure their own title/button rather than estimating them:
`OverworldScene.renderWorldLorePage` and `showTipPopup` pass a paragraph list and
recurse on the leftover onto a "Next ▶" screen. `showTutorialTopics`' detail pane keeps its size
and turns pages instead: `pagesOfSentences(probe, shown, budget, first)` breaks the translated body
between sentences into pages that fit the budget, `first` being the room beside a picture on the
first page. A topic of several paragraphs and `showStoryLog`'s pane do the same with
`pagesOfParagraphs(probe, shown, whole, budget, first)`, which keeps the empty lines,
prefers a break between paragraphs and leaves no page with one line. The arrows of both carry
`turnsText` (`ui/keyLight.ts`), so that the light of the keys stays on them. `showStoryBeat` needs
no fitting -- it's one line -- but follows the same principle by sizing its panel rectangle
to the measured beat and then centering it. See "The between-worlds story beat"/"The
world-entry lore screen"/"Contextual tutorial tips," STYLE.md, for the per-panel layout
numbers. A Text that is only measured, many times and never shown, goes
through `measureOnly` first, which draws nothing (`pagesOfParagraphs` cuts a chapter of the
notebook with it). A row of a list is cut to its column the same way (`fitListLabel`), which takes the
measuring off again, so that the row draws with the size it is given next. A text that is shown and whose
size has to be found goes through `layThenDraw`, as `fitProseToBudget`, the line of a guardian and the blurb of
the Qumatex do, and a whole panel that is laid out at several sizes through `justMeasured(lay)`, as an ordering
question with its explanation is: in it every Text is only measured and a formula makes none. Reach for `fitProseToBudget` for any new panel rendering per-world or per-topic authored
prose -- a fixed panel box plus an uncapped `fontPx` is what lets a longer entry for one
world spill off the canvas while every other world looks fine.

**Formulas in question text are typeset, not spelled out.** A quiz prompt or answer in
`data/quiz.ts` marks each formula it contains with `$...$`, and `ui/mathtext.ts` lays the
marked spans out as real mathematics -- subscripts drop, superscripts rise, `√(...)` gets a
radical sign with a bar drawn over its radicand, bra-ket angles are drawn as chevrons,
variables lean while function names
(`cos`, `exp`, `ln`, `sgn`, ...) stay upright. The grammar is only as wide as the question
data needs: `_x`/`_{xy}`, `^x`/`^{xy}`, `√`, and the two shorthands the authored text
already used -- a trailing `†` and Unicode script glyphs (`²`, `₂`) attach as scripts to the
glyph before them. An unbraced script takes the whole run of letters and digits after its
marker, so a second symbol that follows one is braced off it (`c_{i}K_i`, not `c_iK_i`);
`content-lint` check 15 fails on a formula that loses a symbol this way, and on a `_` or `^`
outside the delimiters. Parentheses, brackets and braces are literal everywhere except as a
script argument or a radicand, so an anticommutator `{c_i, c_j†}` keeps its braces. Fractions
stay inline as `a / b`: a stacked fraction doubles a line's height, and these panels render
at 12-13px inside a height budget where that is the scarce resource.

Mark every formula an option carries, not just the one that made you reach for the markup.
A question's two answers are drawn side by side on one panel, so leaving one of them
unmarked (`E ∝ |k|` beside `$E ∝ k²$`) puts two different kinds of text in the same panel
for no reason a reader can see.

A handful of rules keep it legible, and keep a formula-bearing question looking like an
ordinary one, at the game's own sizes.

*Two faces, split at the `$`.* Prose runs are set in `PROSE_FONT_FAMILY` -- the very
`GAME_FONT_FAMILY` a text style gets when it names no family (`ui/gameFont.ts`) -- so the
words around a formula are the same face, size and colour as the words of a question that
carries no formula at all. Only what sits between a pair of `$` gets `MATH_FONT_FAMILY`
(Menlo/Consolas/DejaVu Sans Mono/Liberation Mono, generic `monospace` tail): a formula's
symbols reach past what one text face covers, so a ∝ or a subscript letter inside an
expression would come from a per-glyph fallback and sit hairline-thin beside its own Latin,
where every family in that stack covers Greek and the angle brackets and ships a real oblique
for the leaning variables. Setting the math in a face of its own is the ordinary typographic convention
anyway. The bra-ket angles `⟨` and `⟩` are drawn from a `Graphics` rather than set as
characters, since they are the one thing the formulas use that lives outside the Unicode
blocks a stock monospace face is reliably built to cover -- the stack resolves to Consolas
on Windows, which carries the Greek and the operators but not these -- and a single
character falling back to some other face is the very two-typefaces-in-one-expression look
the stack exists to prevent.

*Baselines, not top edges.* Two faces meet on one line because every box is placed by the
baseline it sits on rather than by its top: a run reports its `above`/`below` as its own
ascent and descent, a script reports the extra reach of its raised or dropped baseline, and
a line's baseline is the deepest ascent on it. Each line starts out as tall as a line of
plain prose and each advances by the prose face's `ascent + descent`, which is exactly
Phaser's own line height, so a formula-free line laid out by this module comes out
pixel-identical to the same string in a plain `Text` -- same wrap points, same width, same
height.

*Fractional widths, whole-pixel draws.* Run widths are measured on a shared canvas context
(`ctx.measureText`), which reports the browser's real fractional advance -- a Phaser
`Text`'s own `width` is its texture's width rounded up to a whole pixel, and read
run-by-run that pads every run boundary until a formula built from several runs sits
visibly looser than the same characters in one `Text`. Vertical metrics come from a
throwaway Phaser `Text` instead (`getTextMetrics`), since it is Phaser's own ascent that
decides where a `Text` puts its baseline; both are cached per font for the life of the page.
Every glyph and rule is still drawn on a whole pixel, since a Phaser Text is a canvas
texture and a fractional offset resamples it -- positions round per draw off the fractional
running cursor, so the sub-pixel error never accumulates. Only widths are fractional:
every vertical metric is whole, the script shifts included, so a formula container's
height is a whole number and a panel stacking the next element at `y += height` keeps
the answer plates under a subscripted prompt on the pixel grid -- `ui/crispText.ts`
snaps each `Text` as it draws, but not the plates, panel rectangles and rules around it. `makeFormulaButton` places its label exactly `padY` below the
button's top edge for the same reason: the container sits at `y + h/2`, half a pixel off
whenever `h` is odd, so the label's offset from it must not be rounded on its own. A
radical's bar drawn with an odd stroke width is moved half a pixel down onto one row,
since centred on a pixel boundary it would smear across two.

*Scripts big enough to read.* Scripts are set at 0.8 of their base with a 10px floor, rather
than the 0.7 real typesetting uses: the smallest text-size preset puts a prompt at 13px, and
a 0.7 script off that is 9px, which in a monospace face is a blur rather than a letter.
Their baselines move by 0.45 of the base size up and 0.19 down, the usual proportions,
rounded to whole pixels.

Two entry points, and both fall straight through to a plain Phaser `Text` when the string
carries no `$` at all -- which is most question text, so most of it never touches this
module:

- **`makeQuestionText(scene, x, y, source, style)`** for a prompt. Returns a `Text` or a
  `Container` with the `width`/`height` a panel stacks its content by, positioned like a
  `Text` with `setOrigin(0.5, 0)`, so a caller's running-`y` layout is unchanged either way.
- **`makeFormulaButton(scene, x, y, label, style, onClick)`** for an answer, reached through
  `OverworldScene`/`HubScene`'s **`addQuestionButton`** (`addDialogueButton`'s
  quiz-answer sibling) and `BattleScene.addAnswerButton`. A container has neither a text
  background nor input bounds of its own, so the button stands on an empty `Text` with the
  plate's `backgroundColor` and sets an explicit rectangular hit area; it also carries the label's plain reading on a `text`
  property, since both headless harnesses find a clickable by looking for an interactive
  object with a string `text`.

  Two things about a container button are worth knowing before writing another one. Its hit
  area is measured from the container's **top-left**, `Rectangle(0, 0, w, h)`, even though
  its children are placed around its centre -- Phaser offsets the local point by the display
  origin before testing it, so the `-w/2 .. w/2` rectangle the geometry suggests leaves only
  the quarter where the two ranges overlap clickable, and nothing about that failure is
  visible in a screenshot. And a hit area is not covered by `component-check`, which reaches
  a button through `emit('pointerdown')` rather than a real pointer; proving one works means
  clicking real screen coordinates across the button's whole rectangle.

Every panel that asks a question goes through these: `OverworldScene.renderEncounterPage`,
`BattleScene.renderQuestionPanel` (Landau's Analytic question and Sklodowska-Curie's
Ultimate streak) and `scenes/panels/feynman.ts`'s move-level streak. All of them hand a wrong pick to
`scenes/panels/rightAnswer.ts`'s `showRightAnswer(scene, panel, right, goOn)`, which lights the right
plate and calls `goOn` on the next press anywhere, on Space or on Enter, with the press grace. `content-lint`'s check
15 holds the markup itself together -- balanced `$`, balanced fences inside a span, no
dangling `_`/`^`/`√` -- since a malformed span is still a perfectly valid string that
`tsc` has no opinion about.

**Returning to the Hub always snapshots the in-progress world first.**
`OverworldScene.returnToHub()` (Enter or the Lab hint, and `returnToPreviousWorld()`'s World-1
case -- every path from a world back to the Hub) calls
`closeDialogue()` and then `saveMapState()` before `leaveTo('Hub')`, so the registry's
`mapState` key always reflects
wherever the player actually stood, not just wherever a wild encounter/goal/middle-row event
last happened to fire (`saveMapState`'s other call sites). The `closeDialogue()` is what
`advanceToWorld`/`returnToPreviousWorld` do for the same reason: the Lab hint of a touchscreen works over an
open panel, and a panel's move-effect preview chain is keyed on the scene instance Phaser
reuses across `scene.start`, so a chain left registered would read as already running the next
time that panel opens with its timer long since destroyed by the scene's own shutdown.
Asked for while a step is under way, it waits for the step to arrive (`hubOnArrival`, read by
`advanceWalk`): `playerTile` is already the tile being stepped onto, and leaving before
`arriveAt` has run would save the player on a wild, a token or a guardian's row whose arrival
never happened. An arrival that opens a panel takes the place of leaving.
`HubScene.canResumeWorld(world)`
reads that same `mapState` key (`.world === world`) together with `visitedWorlds` to decide
whether the Hub door (and the Lab's own Enter key, `HubScene.create()`'s `keydown-ENTER`
listener, which calls the door's own `enterWorld()`, guarded by the same
one-panel-at-a-time `dialogueContainer` check every Lab station already uses and by the press
grace) can promise a resume-in-place, and `doorTarget()` adds `mapFitsForm()` for World 10;
`mapState` is registry-only and doesn't survive a page reload the way
`visitedWorlds` does, so checking both is what keeps a reloaded session's door label from
promising a resume it can no longer deliver. It belongs to one run rather than to a save
slot, so `TitleScene.loadIntoRegistry()` drops it whenever it loads one (at boot, on a mode
switch, and after an erase): whichever run is picked from the title screen lays out its own
world instead of inheriting the corridor the previous one left standing.
`HubScene.doorLabel()`/`enterWorld()` and the Lab's
`keydown-ENTER` handler all read this one predicate rather than three separate checks that could
drift apart.

**Walking is integrated a frame at a time, not tweened a tile at a time.**
`OverworldScene.update()` reads the held direction while the player stands (`heldDirection()`:
the arrow keys and the on-screen arrows as one held state; of a sideways and a lengthwise
direction held together, the sideways one while `canStep` allows it and the other where it does
not, so the player slides along a wall) and `tryMove(dx, dy)` starts a step:
it refuses a step while one is under way, or where `canStep` does (off the walkable grid, or onto
the throat row while the rival lives), and otherwise moves `playerTile` to the destination at once and sets `stepTarget`.
`advanceWalk()` then carries `camPos` toward `stepTarget` at `WALK_MS_PER_TILE` (220 ms a
tile of wall time -- it integrates `game.loop.rawDelta`, since the smoothed delta Phaser hands
`update()` is pinned to the 60 fps target while the page is out of focus or in its post-reset
cooldown -- and never more than one tile in a frame), and on arrival runs `arriveAt(x, y)` --
`refillHidden`, `maybeTriggerEncounter`, `maybeCollectToken`, `maybeReachMiddle`,
`maybeReachGoal`, in that order -- then, if nothing opened a panel and a direction is still
held, starts the next step and spends the same frame's leftover distance on it. That carry-over
is what makes a held key one continuous motion: the camera crosses every tile boundary at full
speed. (A tween per tile cannot do this -- its own ease-out, Phaser's zero-delta first tween
frame and the next tile's ease-in leave the camera near-still for about four frames on every
tile, which reads as a stutter while walking.) `moving` is true exactly while `stepTarget` is
set; the prompts, `confirmAction` and `returnToHub` read it, and the check scripts
(`playthrough-check.mjs`'s `waitNotMoving`, `shots.mjs`'s walk-in) poll it between steps.
`create()` clears both, since Phaser reuses the scene instance across `scene.start`.

**A walked world refills itself, out of sight in both directions.** `OverworldScene`'s `refillHidden()`
-- run from `arriveAt`, a step's arrival, since which ground is hidden can only change when the player
moves -- tops both populations back up to their ceilings, a wild at a time (`respawnWild`) and a pickup
at a time (`respawnToken`). Both draw their tile from the single `respawnTiles()` candidate set, which
is where every placement rule lives: out of sight in either direction -- past `RESPAWN_MIN_ROWS_AHEAD`
to the north (computed from `projection.ts`'s `SIGHT_TILES`, how far ahead a wild or a pickup is seen,
not a literal, so a longer sight cannot start popping spawns into view) or past
`RESPAWN_MIN_ROWS_BEHIND` to the south (computed from `CAMERA_BACK_TILES`, since what bounds that side
is where the camera sits, plus slack for `playerTile` moving to a step's destination while the camera is
still on its way from the tile behind) -- on ground the player can actually walk to (`reachableGround`
from the start tile, recomputed whenever the scene takes a walkable grid, generated or restored), empty,
outside `passZoneRows` -- recomputed at runtime from the three points the scene already holds, rather
than stored -- and off the start/goal/guardian tiles. On top of that, `respawnWild` keeps generation's
own rules (one encounter per row, never in a run narrower than 2 tiles via `walkableRunWidth`, and
`leavesWayOpen(tile)`: `world/wilds.ts`'s `keepsWayOpen`, which refuses a tile where the wilds together
would close the way) and draws from the same `getWildPool(this.world)` the generator did, so no world's
pool rule can drift; `respawnToken` prefers ground off the way as `scatterTokens` does (`detourGround`,
kept in the scene's `detour` grid) and values its drop with the same `pickTokenValue(world)`. Both build
their sprite through `addCrystalSprite`/`addTokenSprite` -- the per-tile builders `spawnCrystalSprites`/
`spawnTokenSprites` also loop over at map entry -- which create hidden, leaving `updateWorldSprites` to
decide visibility from projected depth on the next frame, and to make the label (`makeLabel`) on the first
frame it is near enough to be read, since most sprites of a world are never read in one visit. `surveyRespawnGround` walks the grid once per
refill and shuffles the open tiles, and what a tile has to satisfy is asked by the placer, of the few it
looks at before one fits, since the largest map has thousands of them.

`wildTarget`/`tokenTarget` are the two ceilings (DESIGN.md §2's "Respawning"), counted off
the actual placements in `generateMap` and carried in `SavedMapState` alongside the grids.
Because the wild ceiling is counted off that scatter, a poor scatter would be a world the
refill keeps poor, so `generateMap`'s per-row density roll is followed by a floor: rows picked at
random get a wild until the map holds `leastWilds(density)`, the preset's `atLeast`. Both the roll and the
floor place through the same `placeWildOn(row)` helper, which is where the per-placement
rules (never the player's own row, never a token tile, never a landmark, never a row that already
holds one, never a tile that would close the way) live, so a guaranteed wild obeys exactly what a rolled one does.
Both bound the *concurrent* population only -- a map gives back without limit over time, which
is what lets a player farm a corridor, and holds only what it stood up at any one instant,
which is what keeps the density preset meaningful. They are the reason a respawn calls
`saveMapState()`: the grids are shared by reference with the registry's `mapState`, so
mutating a tile propagates for free, but these two are scalars and are genuinely copied. They
deliberately get no `SaveData`/`defaultSave`/`persistFromRegistry` entry -- unlike the
registry-then-persist rule's ordinary case, this is per-map state whose own map is
registry-only and regenerated on reload, so a persisted count would describe a map the
reloaded session doesn't have.

`WORLD_NAMES` follows the naming law of `WORLDS.md` §1, a physics word and a terrain word that
are both visible on the screen. `WORLD_RIVALS`' own names (and, per-type, `RIVAL_9_NAMES`) instead follow
"Polycrystalline `<real compound>` Golem" -- the world's own topic anchors which compound
(see DESIGN.md §2) -- so check both tables together when renaming a world, since a mismatched
rival name is easy to miss if only `WORLD_NAMES` is updated.

## Guardians

Every guardian has its own avatar builder in its own file, each with its own silhouette --
distinguishable from the others by outline alone even at the Lab's small `0.72` scale, in
greyscale (see STYLE.md's "Guardian panel headers" for what the ten have in common and its
per-guardian overworld sections for each design and the physics it states). The builders paint
their still layers once into textures (`art/guardians/figure.ts`'s `paintedLayer`) and move those,
so a figure costs a frame a few images and one small `Graphics` for what runs along it. Every guardian spawns through one
unified `OverworldScene.spawnGuardianSprite` (looked up from the `WORLD_GUARDIANS` table), not a
bespoke `spawnXSprite` per guardian, and all share one chime, `playGuardianChime()` in
`audio/sfx.ts`, played once as a panel opens.

**Renaming a guardian is a display-layer change, not a mechanic change.** `WORLD_GUARDIANS[N].id`
(a `metGuardians`/save-list key, never displayed) can stay whatever it was, or change to match --
nothing special-cases a specific id string. What actually needs touching for a rename: the
avatar file + exported function name (by convention, `art/<name>.ts`'s `make<Name>Avatar`
-- the game itself doesn't enforce the name, but `scripts/art-sweep.mjs` finds the avatar
builders to sweep by matching it, so one named otherwise silently stops being covered), the `WORLD_GUARDIANS` entry's
`id`/`name`/`quote`/`avatar` fields, the corresponding `import` line in `OverworldScene.ts`, and
every doc that names the guardian by name (DESIGN.md §5, this file, DEVELOPMENT.md, README.md --
`grep -rn` the old name across the repo, not just `game/src/`, since course-content
cross-references in DESIGN.md's crystal database can share a physicist's name with a guardian
without being about the guardian at all -- e.g. "Anderson localization"/"Anderson's theorem"
physics terminology (DESIGN.md, `quiz.ts`) has nothing to do with the guardian named Anderson, so
a blind find-and-replace on a name is unsafe).

**Landau (world 4), Majorana (world 5), Anderson (world 6), Feynman (world 7), Kondo (world 8),
Franklin (world 9), and Skłodowska-Curie (world 10) all have real mechanics**, following the
same `open: (s) => showXPanel(s)` pattern as Noether/Bloch/Dresselhaus (see "Guardian panels"
above for the `scenes/panels/` file-per-guardian convention every one of them follows):
- **Franklin's passive panel** (`scenes/panels/franklin.ts`'s `showFranklinPanel`) is a
  list+detail panel (`scenes/panels/listDetail.ts`, the same shape Kondo's uses, "Candidate-
  crystal lists" above): the left column names the five `FRANKLIN_PASSIVE_IDS`, a row click
  only previews (`scene.franklinPreview`/`franklinPage`, `GuardianPanelHost` fields on both
  scenes, reset by `closeDialogue()` like every other preview field), and the right column
  opens with `listDetail.ts`'s `renderPassiveDetailHeader(scene, container, material,
  displayName, haloIds, haloAlpha, centerX, y, rightColW)` -- the player's own current crystal
  (`makeCrystal`, the same call convention `BattleScene` uses) standing on a ground shadow
  inside the shared recessed preview stage, wearing the halos of `haloIds`
  (`art/passiveHalos.ts`'s `addPassiveHalos`) -- then the passive's `description`, and `renderStatusAndConfirm`'s status line
  and one confirm button. An active passive's pane passes the whole active list as `haloIds`
  at full alpha (what the crystal wears in battle); an inactive passive's passes its own id
  alone at `0.45`. The crystal in that header is size `40` rather than `DETAIL_CRYSTAL_SIZE`
  so the widest halo stays inside the stage. Each row carries its passive's
  slot diamonds through `renderListColumn`'s `badgeFor` hook (`art/slotIcons.ts`'s
  `makeSlotPips`, `slotPipsWidth` taken out of the label's fit). Slots are bought from their
  own row in the left column under the rows (`renderSlotRow`, rendered into
  `chromeBlock` with the way out: the crystal's ladder as `slotMeterStates(used, owned,
  PASSIVE_MAX_SLOTS)` diamonds beside "Buy slot N (`<cost>`)" for the next rung of
  `PASSIVE_SLOT_COSTS`, dimmed when unaffordable, then a dimmed no-op "All slots owned" tag;
  the label drops to its short form, "Buy (`<cost>`)"/"All owned", when the measured button
  and the diamonds would not fit the column side by side), never as a passive row -- a slot
  is room, not a sixth ability, and a row would read as one. Sharing the button's row keeps
  the ladder from costing the list a row at the largest text-size preset. The button's
  height is measured off a throwaway sample and handed to `renderListColumn` as
  `reserveBelow`, and its label is capped at `SLOT_BUTTON_CAP` (`1.3`). State is read through
  `data/passives.ts`'s `activePassiveIds`/`passiveSlotCount`/`passiveSlotsUsed` and written
  by four panel-local functions -- `buyPassive` (deducts, appends to `passivesUnlocked`, and
  activates in the same click if the passive fits the free slots), `activatePassive` (adds
  the passive, first setting aside whichever oldest-equipped entries `displacedBy` says it
  needs the room of -- the same list the status line named before the click; never reached
  for a passive whose `slots` exceed what the crystal owns, since that button is inert),
  `deactivatePassive` ("Set `<name>` aside"), and `buySlot` (the next rung:
  `passiveSlotsByOwner[owner] += 1` for `PASSIVE_SLOT_COSTS[owned]`) -- each of which
  persists, `destroyPanel`s and reopens, since every one changes state the panes read, and arms
  the press grace (`ui/pressGrace.ts`), since every one leaves another button in its own place
  ("Learn" becomes "Set aside", slot 1 becomes slot 2). Like Kondo's self-buff
  moves (below), a passive is never gated by `MOVE_COMPATIBILITY` at all (the same "player-learned
  technique, not a quasiparticle a crystal has to host" reasoning) -- every passive is always
  purchasable regardless of current form, so this panel has no "wrong form" empty state to
  special-case. The pane (a `104`px stage, a three-line description, a status line and a
  button) clears the canvas floor by a few pixels at the Large text-size preset, which is the
  room the header's own intro-quote fit (`guardianHeader.ts`, STYLE.md's "Guardian panel
  headers") buys it, verified via a live headless-Chromium run at
  every `fontScale` preset for every row in both the one-slot and two-slot states. See
  "Stats and battle resolution" above for exactly how each of Franklin's five passives hooks
  into `BattleScene`.
- **Franklin's halos in a world.** `OverworldScene.drawPlayerGround()` fills `playerGround`, a
  container inside `player` under its crystal, with its shadow or, when `allActivePassiveIds` has
  any, with the one still image of shadow and halos that `addPassiveHalos` paints. It runs in `create()` and at the end of
  `refreshPlayerCrystal()`, which `franklin.ts`'s `writeActive` calls, so making a passive active or
  setting it aside shows at once.
- **Franklin's halos in battle.** `BattleScene.create()` calls `addPassiveHalos` once with
  everything of `playerActivePassives` that has an entry in `PASSIVES`, around the player's own
  ground shadow (`PLAYER_POS.x, PLAYER_POS.y + SHADOW_DROP`), into an arena-tagged container.
  `art/passiveHalos.ts` holds one painter per passive id in `HALOS`, each painting in its own band
  of the ground's ellipse, and splits what it paints into a part that stands still and a part that
  breathes: two paintings (`farLand.ts`'s `addPainting`), the second with one slow alpha tween, or
  a single one with `still`. Beside `HALOS` are the strokes they share: `softRing`, `line`, `spot`,
  `glint` and `through` (a stroke kept only where a gradient lets it). What each halo shows is in
  STYLE.md's "Battle status effects".
- **Feynman's move-leveling panel** (`scenes/panels/feynman.ts`'s `showFeynmanPanel`) is a
  different mechanic shape entirely from every other guardian's -- not a purchase catalog, but
  a leveling attempt against a move the player already owns. `renderMoveLevelList` is a
  list+detail layout (`scenes/panels/listDetail.ts`, "Candidate-crystal lists" above) over
  `scene.getUnlockedMoves()` filtered by `hostableMoveIds(registry)` (`data/materials.ts`: the
  current form's `compatibleMoves` plus the Anderson dopant's, the same set `getBattleMoves`
  filters by), with every unlocked Kondo move kept -- deliberately not `getBattleMoves()` itself,
  whose single-active-Kondo-move rule is a battle-loadout choice, not a limit on leveling. A
  move the present form can't carry leaves the list until a transmute/fusion/doping brings it
  back, at whatever level it already had. Paginated by `renderListColumn` via
  `scene.feynmanPage`/`scene.feynmanPreview`. Rows go through `listDetail.ts`'s
  `carriedMoveRowLabel` (`tunedMoveDisplayName`, or a Kondo cloud's own name), **not**
  `moveDisplayName`, and so do the Moves station's; Kondo's rows are the clouds' own names for
  the same reason: the level prefix is the same word on every row of a well-leveled save and
  at the largest text-size preset it alone fills the `200`px column, trimming every row to an
  identical "Infinite ...". The detail pane, which has the width for the full leveled name,
  previews the selected move at the tier it is currently *carried* at (`renderMoveDetailHeader` +
  `getMoveLevel`, so the cascade matches what a real cast plays) over a `renderStatusAndConfirm`
  block naming what the move is worth now and at the next tier, that tier's streak length (`MOVE_LEVEL_STREAKS`) and its cost
  (`feynmanLevelCost`). The pane reads *two* levels, and the distinction is the whole of this
  panel's own state: `getUnlockedMoveLevel` (registry/save `moveLevels`, the ceiling this move
  has ever reached) decides what the next attempt targets, while `getMoveLevel` (registry/save
  `carriedMoveLevels`) decides what is previewed and what the move actually does in battle.
  Between the two sits `renderCarriedLevelRow`, the tier picker: one `addDialogueButtonAt` per
  tier from base up to the ceiling, laid across the pane width as a fixed row (never more than
  four, so no paging), the carried one dimmed as a no-op, each other one calling
  `carryMoveLevel` -- a free, instantly reversible registry/save write, since the tier itself
  was paid for when it was landed. The row renders nothing at all at ceiling 0, so the pane
  keeps its shortest form until a first tier lands.
  An already-maxed move still selects and previews but gets no confirm button (the same
  nothing-to-commit convention Dresselhaus's current form and Bloch's current world use), the
  picker above it still live; an unaffordable one dims the confirm rather than the row. With no unlocked moves at all the panel
  renders no columns, and Farewell has a row of its own under the one line of text
  (`renderFarewellFooter`). Confirming deducts the cost
  immediately (before a single question is asked, and never refunded) and calls `showLevelStreak`, a self-contained recursive question flow (`getQuestion`
  from `data/quiz.ts`, the same visited-world-filtered pool Landau's own single question
  draws from) built the same way `OverworldScene.showEncounter`'s pre-battle quiz and
  `BattleScene.showUltimateQuestions` are, just living in the overworld panel rather than
  mid-battle -- stops at the first wrong answer (writing nothing) or, on a full streak, writes
  the new tier to registry/save `moveLevels` *and* carries it (`carriedMoveLevels`, so a tier
  just paid and answered for is the one the player walks away swinging) before returning to
  `showFeynmanPanel(scene, outcome)`, whose optional `outcome` is the text above the status
  that says how the streak ended, with the status in its short form under it; it is no saved state, so the panel's next rebuild clears it.
  Every question, and the list the streak ends on, arms the press grace (`ui/pressGrace.ts`), so
  a double click cannot answer the next question or pay for another attempt. See "Stats
  and battle resolution" above for `effectiveMovePower`/`moveDisplayName`, the two places a
  move's level actually surfaces in `BattleScene`.
- **Majorana's hybrid-material panel** (`scenes/panels/majorana.ts`'s `showMajoranaPanel`) lets
  the player fuse two crystals from the pool (`defeatedMaterials`, or `allCrystals()` in
  Superposition Mode) into a new `Material` via `data/materials.ts`'s `combineMaterials(a, b)`,
  which spreads whatever `Material` the matching `HYBRID_RECIPES` entry authored (name/type/moves
  all fixed there, not computed at combine time) and adds only `hybridParents` for the
  fused-visual render, then becomes it immediately via `applyPlayerForm` (see "Player form"
  above). **Not any two pool crystals** -- only pairs with a named entry in `HYBRID_RECIPES`,
  keyed by parent *name* rather than main type -- same-type pairs are allowed when a named recipe
  explicitly covers them (e.g. Graphene + Graphene). The panel is browsed by *result*, not by
  ingredient: `combinableHybridResults(pool)` (`data/materials.ts`) returns every `HYBRID_RECIPES`
  entry reachable from the pool -- a same-name recipe needs only one pool entry of that name
  (fusing doesn't consume the original crystal), a distinct-parent recipe needs both names
  present -- paired with the resolved `parentA`/`parentB` `Material` objects for that entry's own
  detail-pane render. The left column (`scenes/panels/listDetail.ts`'s `renderListColumn`,
  "Candidate-crystal lists" above) lists these results by name; a row click only sets
  `scene.majoranaPreview` (now the previewed *result's* name, not an ingredient's), so browsing
  freely costs nothing -- the right column's own confirm button ("Fuse") is what
  actually commits. The detail pane renders, top to bottom: the two component crystals small and
  side by side (a local `renderParentCrystalsRow` helper, not part of `listDetail.ts` since it's
  Majorana-specific), the resulting hybrid's own full render via the shared
  `renderDetailCrystalHeader`, an epic-plus-physics blurb (`materialdex.ts`'s
  `HYBRID_FUSION_LORE`, keyed by result name, shrinking in whole-px steps floor `9` the same way
  Qumatex's own blurb does), then the cost/status line and confirm button (no button for the
  hybrid the player already is). Deliberately no memory
  of earlier fusions to re-become without recombining -- every visit recomputes
  `combinableHybridResults` from scratch; `createHybrid` doesn't persist anything beyond calling
  `becomeHybrid`, which just runs `applyPlayerForm` (the player's *current* form, hybrid or not,
  already survives a reload on its own via `playerForm`). Each individual result is its own
  one-time `MAJORANA_FUSE_COST` (400) qumatessence unlock (registry/save
  `majoranaUnlockedResults`, a list of result names), charged and recorded inside `createHybrid`
  -- called only from the confirm button, the point the result is first previewed being already a
  free browse -- see the Superposition Mode bullets above and DESIGN.md §5 for the pricing
  rationale.
- **Noether's Moves section** (`scenes/panels/noether.ts`'s `showNoetherShop`/`renderShopBody`/`renderShopMoves`/`renderMoveDetail`)
  browses by move through the list+detail layout ("Candidate-crystal
  lists" below extends to move-browsing too) rather than a flat button list: the left column
  names every one of `ORDINARY_MOVE_IDS` the current form can host (`browsableMoves`), the
  still-unbought ones first and the ones already carried after them, Phonon Beam among these
  since it is never for sale, a row click only
  sets the panel's own preview field (`scene.noetherMovePreview`,
  "Candidate-crystal lists" below), and the right column's `renderMoveDetailHeader`
  (`scenes/panels/listDetail.ts`, backed by `art/moveEffectPreview.ts`'s
  `startMoveEffectPreview`) shows that move's own real battle-effect animation looping, plus either
  the line saying that the move is already carried, or a
  cost/status line and a "Learn `<name>`" confirm button that
  deducts `shopCost` and appends to `unlockedMoves` directly, and points
  `scene.noetherMovePreview` at the move just bought, so the pane stays on it when no row had
  been picked (it otherwise falls back to the first move still for sale). Its page is
  `listDetail.ts`'s `PAGE_OF_SELECTED`, which opens the page the marked row is on, since the
  bought move goes over to the carried half; Anderson's host list comes back the same way. `ANALYTIC_MOVE_IDS`/
  `ULTIMATE_MOVE_IDS` (below) are deliberately excluded from `SHOP_MOVE_IDS` so Noether never
  also offers Landau's/Skłodowska-Curie's own moves.
- **Noether's Stats section** (`renderShopStats`/`renderStatDetail` in the same file) is the same layout over the three
  `Stats` keys: the left column names them via `STAT_LABELS`, a row click sets
  `scene.noetherStatPreview`, and the detail pane carries the stat's own effect line, a
  `statUpgradeCost` status line and a "Raise `<stat>`" confirm button writing registry/save
  `playerStats`. Between the effect line and the cost it carries `data/statLore.ts`'s
  `statLoreFor` paragraph (`STAT_LORE_BRIEF` at the Text Length row's Brief, `STAT_LORE` at
  Detailed): what that stat *is* in physics, since Energy/Momentum/Lifetime are the three
  numbers that define a quasiparticle rather than invented RPG attributes. Its pane is the one in the game with no art block at all, so it renders its
  own name heading (capped at `listDetail.ts`'s shared `DETAIL_NAME_CAP`) instead of calling one
  of that module's detail-header openers, and it calls `stopMoveEffectPreview()` on the way in
  since nothing in it will retarget the Moves section's looping preview.
- **The two sections are one two-level left column, not tabs.** `renderShopBody` draws a
  heading row per section (`renderTreeHeading`, gold and marked `v` when open, dim and
  marked `>` when closed, `shopTab` holding which is open) and runs only the open section's
  entries through `renderListColumn`, indented under it. Headings are chrome rather than list
  items on purpose: paginated as items, the second heading lands on page 2 at the largest
  text-size preset, where a page holds three or four rows. An open list is told what the closed
  heading below it still needs via `renderListColumn`'s own `reserveBelow`.
- **Landau's Analytic-move panel** (`scenes/panels/landau.ts`'s `showLandauPanel`/
  `renderAnalyticColumns`/`renderAnalyticColumn`) is a **list+detail layout** like every other
  selling guardian's: his two fixed moves (`ANALYTIC_MOVE_IDS`:
  `skyfallBeam`/`groundEruption`) are two rows in the left column, headed by
  `data/materials.ts`'s `moveShapeName` -- the bare shape word, "Lance" and "Eruption", with no
  quasiparticle in front of it, since the quasiparticle is what the entries nested under the
  open heading are for (see that function's own comment; the same applies to
  Skłodowska-Curie's two headings below) -- and the selected one
  (`GuardianPanelHost.landauMovePreview`; two rows never paginate, so there is no page field to
  go with it) fills one full-width detail pane. The pane's own `renderMoveDetailHeader`
  call ("Attack effects" in STYLE.md and
  `art/moveEffectPreview.ts` above) shows that move's own real battle-effect animation looping,
  coloured and captioned for the quasiparticle row currently picked in the column beside it
  (`landauClassPreview`, falling back to the saved tuning until a row is picked), its name read
  via `moveDisplayName` with that class passed as `carrying` (folds in Feynman's own level
  prefix), so a row click changes the stage before anything is committed. **The quasiparticle choice is the second level of the left column**, not a strip
  in the pane: `scenes/panels/tunableMoveShop.ts`'s
  `hostableClasses` is every `TUNABLE_MOVE_CLASSES`
  entry (every ordinary Attacks-section class, i.e. everything except Kondo's `'screening'`)
  filtered through `canHost(playerMaterial.type, cls)`, listed as rows under the open move and
  labeled via `quasiparticleLabel`. A row click only sets `landauMovePreview`'s companion
  `landauClassPreview`; the pane's own button commits, either buying (checks/deducts `ANALYTIC_MOVE_COST`,
  appends to `unlockedMoves`) and tuning in one action on a still-unbought move
  (`buyLandauMove`), or retuning free on an already-bought one
  (`retuneLandauMove`) -- either way it writes registry/save `moveClassTuning[moveId]` (a map
  shared with Skłodowska-Curie's Ultimate moves below, since it's keyed by move id, not owner),
  read by `data/materials.ts`'s `getTunedMoveClass` in place of the move's own static `class`
  (which defaults to `'phonon'`, the same universal class Phonon Beam carries) wherever
  `BattleScene` checks quasiparticle-mismatch (both `addMoveButton`'s `!!2x`
  tag and `resolveHit`'s actual damage multiplier) and by `tunedMoveDisplayName`/`moveDisplayName`
  for the label; the move's own static `class` never changes, so an untuned move stays
  purchasable/usable from any form and still asks its question regardless of tuning. Retuning
  only filters at pick time, so a saved assignment can outlive a later transmute into
  a form that can't host it -- `getTunedMoveClass` re-checks `canHost` against the player's
  *current* form every call and falls back to `'phonon'` (universal) when it
  fails, and `tunedMoveDisplayName`/the status line read that same fallback
  rather than the raw saved value, so name and mismatch math can't disagree --
  `tunedMoveDisplayName` reads as "Phonon Lance"/"Phonon Eruption" in that state, the status
  line's own fallback text reads the bare noun instead ("It carries Phonon for now",
  `quasiparticleLabel`). `ANALYTIC_MOVE_IDS` is identity-by-id (`skyfallBeam`/`groundEruption`
  -- neither move has a distinguishing class of its own to filter on). See
  `BattleScene.showAnalyticQuestion`
  (Stats and battle resolution, above) for how a purchased Analytic move actually plays out in a
  fight.
- **Skłodowska-Curie's Ultimate-move panel** (`scenes/panels/sklodowskaCurie.ts`'s
  `showSklodowskaCuriePanel`/`renderUltimateColumns`/`renderUltimateColumn`/
  `pickUltimateClass`) is the same **two-level list+detail layout** Landau's own panel uses, and
  is deliberately **not** built on `tunableMoveShop.ts`'s buy/retune commit logic (though it does
  share that module's `hostableClasses`) -- her pricing
  model has no separate "buy the move" step at all. The fixed `ULTIMATE_MOVE_IDS`
  (`ultimateMeteor`/`ultimateNova`) are her two headings, named via `moveShapeName` -- bare
  "Meteor" and "Nova", same reasoning as Landau's above (there's no forSale/learned split the
  way Noether's own left column has, since picking a class *is* what first unlocks the move); the open one's `renderMoveDetailHeader` shows
  its own animation looping (overridden to the longer `playMeteor`/`playNova`
  sequences via `ULTIMATE_SHAPES`, "Attack effects" in STYLE.md), coloured and captioned for the
  quasiparticle row currently picked in the column beside it (`curieClassPreview`, falling back
  to the saved tuning until a row is picked; `moveDisplayName` with that class as `carrying`), so
  the chain restarts the moment the other move or another row is picked and a meteor is never
  left to finish its fall first. Below it a status line reads what the previewed class costs on
  this move, straight off registry/save `ultimateClassesUnlocked[moveId]` rather than a flat move
  price -- already carrying it, already unlocked (free), `ULTIMATE_CLASS_UNLOCK_COST` (1000)
  qumatessence, or, on the phonon row of a move whose tuned class the form cannot host, the
  reverted line of Landau's pane (`tunedClassOf` against `getTunedMoveClass`) -- and the pane's
  one confirm button ("Carry `<class>`" or "Unlock `<class>`",
  dimmed if the player can't afford that class right now, absent when the move already carries
  it, and absent on an unpaid phonon the move has reverted to, which it fights with for free)
  commits: an already-unlocked class just retunes (writes `moveClassTuning[moveId]`); a new
  one deducts the cost, appends the class to `ultimateClassesUnlocked[moveId]`, retunes, and --
  only on that move's very first-ever unlock -- appends the move id to `unlockedMoves` so it
  appears in the battle menu (`pickUltimateClass` does all of this in one click). Once tuned, an Ultimate move's battle-side quasiparticle-mismatch
  math reads exactly like an Analytic move's (`getTunedMoveClass`) -- no special-casing beyond
  the 3-question gate, which lives entirely in `BattleScene` (see "Ultimate moves defer
  damage/turn-handoff," above, and `showUltimateQuestions` in "Battle move menu is sectioned,"
  above). A row here can be genuinely unaffordable -- with no class yet
  unlocked for a move and too little qumatessence, that row is a no-op click -- but the picker
  needs no dedicated escape button of its own for that case: Farewell is always
  present in the corner (`renderWayOut`) regardless of affordability, so there is no dead-end risk to guard
  against (a too-poor player is never left with nothing clickable and `dialogueActive` stuck
  true).
- **Kondo's self-buff shop** (`scenes/panels/kondo.ts`'s `showKondoPanel`) sells
  `data/materials.ts`'s `KONDO_MOVE_IDS` (five moves: `spinScreening`/`chargeScreening`/
  `symmetryCloud`/`restoringCloud`/`anomalousCloud`, each tied to one of `types.ts`'s
  `'screening'`-class `MOVES` entries,
  deliberately excluded from `SHOP_MOVE_IDS`/`ANALYTIC_MOVE_IDS`/`ULTIMATE_MOVE_IDS`). List+detail
  browse-by-move shop like Noether's above (`scenes/panels/
  listDetail.ts`, "Candidate-crystal lists" above): the left column names all five
  `KONDO_MOVE_IDS` by their own names (paged like every list+detail column); a row click only sets `scene.kondoMovePreview`
  (browsing costs nothing regardless of how many moves are looked at, same as every other
  list+detail panel). Unlike Noether's/Landau's/Skłodowska-Curie's own moves, a Kondo move is a
  self-buff rather than a travelling attack, and what tells the five apart is the cloud a cast
  leaves standing, not the cast (one screening ring for all five) -- so the right column's
  detail header is `listDetail.ts`'s `renderCloudDetailHeader(scene, container, material,
  displayName, cloud, centerX, y, rightColW)`: the player's own current crystal
  (`scene.playerMaterial`, same `makeCrystal` call/ground-shadow-ellipse convention as
  Franklin's own crystal block) at the stage's vertical middle, wrapped in
  `art/screeningAuras.ts`'s `addScreeningAura` for `KONDO_CLOUD_BY_MOVE[id]` -- the very call
  `BattleScene.syncScreeningAura` makes -- at battle's own aura-to-crystal proportion
  (`PLAYER_HEAD_RISE + 5` over `PLAYER_CRYSTAL_SIZE`, from `battle/hud.ts`), capped to the
  stage, with no cast playing. Feynman's pane and the Lab's Moves station still show a Kondo
  move being cast, through `renderSelfBuffMoveDetailHeader` (the `'buffring'` loop centered on
  the crystal: `art/moveEffectPreview.ts`'s `travelsAcrossField` check keeps it on the one
  point it is given, and `art/attackShapes.ts`'s `playRing` collapses its own
  `Phaser.Math.Linear(from, to, 0.12)` origin to that point when `from` equals `to`, the same
  call `resolveSelfBuff` makes for a real cast). Below that: the move's own `description`
  (`data/materials.ts`'s `Move.description`, only Kondo's five moves carry one) through
  `panels/cloudDescription.ts`'s `cloudDescription(moveId, level)`, which swaps the phrase
  stating its strength for the number `data/balance.ts` gives at the tier the cloud is carried
  at -- so a reworded description has to keep that phrase, or the helper has to follow it --
  then a
  cost/status line and a confirm button -- "Learn `<name>`" for a
  still-unbought move (dimmed if unaffordable, priced at `KONDO_CLOUD_COST`), "Make `<name>` active" for an already-bought,
  inactive move, or a dimmed "`<name>` (active)" tag (no-op click) for whichever one is currently
  active (registry/save `kondoActiveMove: string | null`) -- the one action that actually
  checks/spends the cost and, for a still-unbought move, appends it to `unlockedMoves`. Buying
  the very first Kondo move auto-activates it (so a purchase is never silently unusable); buying
  another on top of an already-active one doesn't -- switching between already-bought
  moves is always its own explicit click either way, and only one can ever be active at a time.
  None of the five is gated by `MOVE_COMPATIBILITY`, so every one of them is always for sale
  until bought -- there's no empty/wrong-form state to render here, unlike Noether's shop. Kondo
  has no committed-choice field of its own the way Anderson's two-step pick does -- like
  Majorana/Landau/Skłodowska-Curie, `scene.kondoMovePreview` alone drives the whole detail
  pane, and the actual commit is registry/save `kondoActiveMove`, written only by the detail
  pane's own confirm button. This active/inactive split is a narrow, Kondo-specific special case
  in `getBattleMoves` (`data/materials.ts`): a `KONDO_MOVE_IDS` entry is surfaced purely by
  whether it equals `kondoActiveMove`, checked before (not intersected with) the ordinary
  `compatibleMoves` filter every other learned move goes through -- no other move class has (or
  needs) an equip-slot-style mechanic like this. In battle, casting one calls `BattleScene`'s
  `resolveSelfBuff`/`tickBuff` (see "Self-buffs (Kondo's five moves)" above) to apply its
  one fixed cloud (`KONDO_CLOUD_BY_MOVE`, no randomness -- the move id decides which cloud
  is raised) on the caster's own side, not the opponent.
- **Anderson's impurity-doping panel** (`scenes/panels/anderson.ts`'s `showAndersonPanel`/
  `learnImpurityMove`/`dopeInSelected`) is its own two-step pick (host, then move), and
  only its first step uses the list+detail layout ("Candidate-crystal lists" above) -- the
  second stays a plain `renderPagedButtons` list, since a move has no crystal art to preview.
  Step one picks a host crystal (`defeatedMaterials`, or every crystal in Superposition Mode --
  same pool source as Dresselhaus/Majorana), filtered to exclude any `isHybridMaterial` (a
  Majorana fusion, or one of world 10's own named recipe-result wilds) -- doping in an
  impurity is meant to be one real compound's own excitation, not a channel a fusion already
  borrowed from two others. A left-column row click only sets `scene.andersonHostPreview`
  (which host is currently shown in the right/detail column) -- committing to that host (the
  right column's own "Dope in `<name>`" confirm button) is what sets `scene.andersonSelection`
  and advances to step two; it does not touch `andersonDopant`, so previewing or even
  committing to a host to browse its moveset and backing out doesn't disturb whatever's
  already doped in. Step two looks the host up via `findMaterialByName` (a compound spawning in
  several worlds carries one moveset in all of them, `content-lint` check 18, so the first entry
  is the compound's) and lists two kinds of row. Each of its `.moves` the player has not learned
  is a row for `learnImpurityMove`, which charges the host price if it is still due and appends
  the id to `unlockedMoves`. `hostDoping` decides whether there is also the one free
  "Dope in `<host>`" row, which teaches nothing: the host is not the current dopant, and either
  its type opens a class outside `hostableMoveIds(registry)` or the host is already paid for. Its
  label names the learned moves the host would make usable. In Superposition Mode every move is
  learned and every host counts as paid, so that row is the whole step. Both kinds end in
  `dopeInSelected`, which writes `andersonDopant`, persists, and calls
  `scene.refreshPlayerCrystal()` to put the new guest on the
  player's own crystal without leaving the scene. No `applyPlayerForm` call at all -- see
  "Player form" above.
  `scene.andersonSelection: string | null` is reset in both
  `create()`/`closeDialogue()`, and `scene.andersonMovePage` (the second step's own pager) and
  `scene.andersonHostPreview` (the first step's own list+detail preview field) reset alongside
  it at every one of those same reset points. Each individual host is its own one-time
  `ANDERSON_DOPE_COST` (35) qumatessence unlock (registry/save `andersonUnlockedHosts`, a list
  of host names), charged and recorded inside `learnImpurityMove`, beside the `unlockedMoves`
  append -- never by the dope row, and not at the
  host-preview or step-one-confirm points, both of which stay a free browse. See the
  Superposition Mode bullets above and DESIGN.md §5 for the pricing rationale.

**Every guardian stands mid-corridor, not at the goal or start.** `GuardianDef.tile` is `'goal' |
'start' | 'middle'`, but every current `WORLD_GUARDIANS` entry uses `'middle'` -- `world/mapgen
.ts`'s `generateWorldMap` computes a `mid: GridPoint` (on the one clearing that every route
from `start` to `goal` is routed through, not just a point near the geometric middle of one of
several possible routes -- see the `world/` file-tree entry above and DESIGN.md §2)
alongside `start`/`goal`, threaded through `OverworldScene.midTile` and `SavedMapState` the same
way `goalTile`/`startTile` are. Reaching that row (`OverworldScene.maybeReachMiddle`, mirroring
`maybeReachGoal`'s "whole row counts, not one tile" rule) sets `reachedMiddle` and calls
`maybeAutoOpenMiddleDialogue()`. That call is attempted on every step onto the row, not only the
one that sets the flag, and `closeDialogue()` retries it too: the same tile can carry a wild or a
token, both handled earlier in the same move-completion, and either leaves a panel up that makes
the auto-open a no-op. `openGuardian` is the only writer of `metGuardians` in the game, so a
skipped introduction would leave that guardian unmeetable for the rest of the map -- the retries
pass `onlyIfUnmet`, which is what keeps them from reopening an already-met guardian's panel every
time the player crosses the row. A return to the world asks the same way, except from a battle
(`afterBattle` in the scene's data): a fight on the row comes back to the open panel, the Lab door
to the prompt. It is the mid-corridor counterpart to `maybeReachGoal()`/
`maybeReachGoal`, both still used for the goal tile's own panel. `'start'`/`'goal'` remain valid
`tile` values (and `spawnGuardianSprite`'s tile-lookup still branches on all three) purely so a
future guardian could choose them; nothing currently does.

## Lab stations and settings

**The Lab's seven reference/settings stations** (`scenes/panels/hubStations.ts`'s
`LAB_STATIONS` array -- `showMovesPanel`/`showStatsPanel`/`showAbilitiesPanel`/
`showTutorialTopics`/`showStoryLog`/`showSettingsPanel`/`showTitleScreenPanel`, each taking
`scene: HubScene`):
built the same way a guardian panel file takes `scene: GuardianPanelHost` (see "Guardian panels"
above) -- these seven only ever run from `HubScene`, since pressing `Enter` in any
Overworld scene goes straight there (`leaveTo('Hub')`, no menu/overlay of choices in
between) rather than opening anything mid-world. Each is a pure function of registry/save
state (player stats/moves/passives, game settings), not of anything tied to
being mid-world, which is what makes moving them out of `OverworldScene` safe. They follow
`HubScene`'s own `dialogueContainer`/`closeDialogue()` overlay convention (both made public,
not private, on `HubScene` for the same "panel modules living outside the class can't reach a
`private` member" reason `OverworldScene` widens its own dialogue infrastructure), gated so a
station can't open over another already-open panel (`HubScene.addStation`'s
`dialogueContainer` check). Each `LAB_STATIONS` entry also carries a `visible(scene)` predicate
-- true unconditionally for Moves/Stats/Tutorial/Story/Settings/Title Screen, and for Abilities only
once `passivesUnlocked` is non-empty, or the current form carries a built-in passive
(`builtInPassiveIds(getPlayerMaterial(...))`, a hybrid's Hybrid Aura -- so fusing at
Majorana's avatar in the room reveals the station on the panel's close), or
`isSuperpositionMode()` is true, which grants every passive anyway --
`HubScene.buildStationGrid()` filters `LAB_STATIONS` by this before laying out the room's
station rows, so Abilities simply doesn't appear until there's something to check there. It is
called from `create()` and again from `closeDialogue()`, since a panel can change what belongs
in the room without the player leaving it (learning a first passive from Franklin's avatar is
what makes Abilities visible); a signature of the row labels makes the second call a no-op
unless the set actually differs.
`showMovesPanel` browses `getBattleMoves(registry)`
(learned ∩ currently form-compatible, not the raw `unlockedMoves` list; a move the player has
learned but can't currently use simply isn't listed until they transmute into a form that
supports it) through the shared list+detail scaffolding (`scenes/panels/listDetail.ts`, see
"Guardian panels" above), the same way every guardian who deals in moves is read. Its own
`browsableBattleMoves` orders the column ordinary attacks → Analytic pair → active screening
cloud → Ultimates, power ascending inside each group. The pane beside it opens with that
move's real battle-effect animation looping on a stage at the tier it is actually carried at
(`renderMoveDetailHeader` + `getMoveLevel`), overriding the per-class silhouette with
`ANALYTIC_SHAPES`/`ULTIMATE_SHAPES` and coloring it by `getTunedMoveClass` for a tunable move,
exactly as `BattleScene` does, or its ultraquantum animation where the edition says that it is thrown in that form
(`quantumMove`, "The Ultraquantum edition" below); a `screening`-class move is raised on the caster rather than
thrown, so it uses `renderSelfBuffMoveDetailHeader` over the player's own crystal instead.
Below the animation: a `<quasiparticle> carrier. Power N.` line (`listDetail.ts`'s `moveFact`/
`renderFactLine`, which Noether's pane shows over the price too, and Landau's and Skłodowska-Curie's
as `powerFact`, without the carrier that their rows name; the number is `effectiveMovePower`, so a Feynman level shows up here too) or, for a screening cloud,
`cloudDescription` at its carried level, the text Kondo's own pane shows; then `data/moveLore.ts`'s `moveClassLoreFor` paragraph on what
the quasiparticle is in physics (`MOVE_CLASS_LORE_BRIEF` at the Text Length row's Brief,
`MOVE_CLASS_LORE` at Detailed), shrink-fitted with `fitProseToBudget`. A row click is a
scoped update (`movesSelectedId`/`movesPage` on `HubScene`, panel state only, reset by
`closeDialogue()`); a page flip rebuilds. `showAbilitiesPanel`
is the "check anytime" surface for every passive the crystal currently runs, the same
list+detail scaffolding as `showMovesPanel`: its rows are `builtInPassiveIds(getPlayerMaterial(
...))` (a hybrid's Hybrid Aura) followed by every `PASSIVE_OWNERS` owner's
`activePassiveIds` (stale ids dropped), each owner row carrying its slot diamonds through
`renderListColumn`'s `badgeFor`; under the rows, one meter row per owner
("`<PASSIVE_OWNER_LABELS[owner]>` slots" beside `slotMeterStates(passiveSlotsUsed(...),
passiveSlotCount(...), PASSIVE_MAX_SLOTS)`), reserved through `reserveBelow`. The
detail pane opens with `renderPassiveDetailHeader` (the selected passive's own halo at full
alpha, or no halo for a built-in one, whose look is the hybrid crystal's own glow), then a
"Takes N slots" row with its diamonds or "Part of your crystal, takes no slot.", the
`description`, and where it is switched. A local `addPipRow` lays a text and a diamond group
out centered as one, for both the meters and the pane's slot row. Row clicks are scoped
updates (`abilitiesSelectedId`/`abilitiesPage` on `HubScene`, panel state only, reset by
`closeDialogue()`), so a player doesn't have to walk back to the guardian's own panel just
to remember which passives are running or what each does.

**The Lab's guardian gallery** (`HubScene.spawnGuardianAvatars`/`guardianSlot`/
`showGuardianTooltip`, called once from `create()`): every guardian in registry `metGuardians`
(every guardian at all in Superposition Mode) stands in the room as their own avatar, and
clicking one opens that guardian's panel directly -- no roster list in between. The data comes
from `OverworldScene.guardianRoster()`, a public static projection (`GuardianRosterEntry`) of
the private `WORLD_GUARDIANS` table carrying id/name/`shortName`/world/`blurb`/`labelColor`/
`avatar`/`open`; the avatar is that guardian's own `art/<guardian>.ts` builder (the same one
their overworld sprite and their panel's header portrait use, never a Lab-specific copy), and
`open` is the exact same callback `WORLD_GUARDIANS` dispatches to when the player walks up to
that guardian mid-world. This works because `HubScene` implements `GuardianPanelHost` (see
"Guardian panels" above) with its own copies of the qumatessence readout, `applyPlayerForm`,
`refreshPlayerCrystal`, `advanceToWorld`, and every per-guardian pagination field, so a guardian's panel has everything
it needs without the player's world/scene/position ever changing just from opening it.
`guardianSlot(world)` is the pure layout half -- ten fixed slots, five per upper corner, each
cluster stacked one-over-two-over-two and filled in the order its module-level
`GUARDIAN_LEFT_CLUSTER`/`GUARDIAN_RIGHT_CLUSTER` list lays out, keyed by world so a guardian
never moves between visits (see STYLE.md's "The Lab's guardian gallery" for the geometry, labels, and hover readout). The
click target is a near-transparent interactive `Rectangle` covering the slot rather than the
avatar `Container` (a Container has no hit area of its own) and takes the same
`dialogueContainer` one-panel-at-a-time guard the station rows use.

**Six of the Lab's eight non-door panels** (every station above except Tutorial and Story,
plus `HubScene`'s own `renderMaterialdexPanel`) share one heading color -- `hubStations.ts`'s
exported `LAB_TITLE_COLOR` (`#ffe066`); Tutorial's and Story's headings each read in their own
panel's stroke colour instead (`TUTORIAL_CYAN_HEX`, `STORY_LAVENDER_HEX`). The Moves, Stats, Abilities
and Settings panels share one centered-content geometry on top of that: `hubStations.ts`'s
`labPanelColumns(panelWidth)` returns a fixed `contentCenterX`/`contentWrapW` margined in from
both edges of the panel (Tutorial and Materialdex lay out their own two-column list/detail
shape instead, and the Title Screen panel its own short centered confirm stack). A panel's own
themed motif (`art/labMotifs.ts`'s `makeQumatexMotif`/
`makeRoadMotif`/`makeMovesMotif`/`makeStatsMotif`/`makeAbilitiesMotif`/`makeTutorialMotif`/
`makeSettingsMotif`/`makeTitleScreenMotif` -- fixed-px art, never run through `ui/text.ts`'s
`fontPx()`/`fontScale()`) is never drawn inside the panel; each `LAB_STATIONS` entry (and
`HubScene`'s own hardcoded Qumatex and door rows) instead carries its
motif builder for `HubScene.addStation` to plant inside that station's own plate on the
console, at a much
smaller fixed size (`STATION_MOTIF_SIZE = 22`) than a motif drawn inside a full panel would
use. A panel whose own row list can grow long caps its row font scale
(`Math.min(fontScale(scene), 1.3)`) rather than
adding a shrink-to-fit loop, the tradeoff `showAbilitiesPanel`
make; `showTutorialTopics`' detail pane turns pages (see "Long authored prose is
fitted to the canvas" above).

**Story Mode vs. Superposition Mode** (save/registry `superpositionMode`, picked on
`TitleScene`'s title screen via `addModeSelector` -- a two-button picker, not a toggle; Story
Mode is just `superpositionMode: false`, no separate field): Superposition Mode is a
testing/exploration aid, not part of normal progression. This same flag also selects which of
`data/save.ts`'s two independent localStorage slots a given save reads from/writes to (see
"Save schema" below) -- Story and Superposition progress live in entirely separate files, never
sharing state. A save of this mode is born where a finished Story Mode stands: `defaultSave(true)`
takes the fields of `data/epochs.ts`'s `finishedStory()`, which are the epoch, the progress of all three, `worldLoreSeen` and
`storyBeatsSeen`. They are given there, with the random impurity, and not in the grant below, which is given anew
by every scene and would take back a rival that the map stood up again. `tipBodyFor` has a welcome of its own for the
mode (`SUPERPOSITION_WELCOME`), and both welcomes have the same words on what the Lab is, in a paragraph of their own. Several things key off `isSuperpositionMode()`:
- `OverworldScene.applySuperpositionUnlocks(registry)` (exported right after `BUILT_WORLDS`,
  registry-only with no scene/world dependency of its own) is the shared "everything is
  already unlocked" grant, called from two places: `HubScene.create()` (which stands every
  guardian's own avatar in the room regardless of `metGuardians` in this mode, so each one's
  panel is already fully unlocked on a save that's
  never crossed a pass) and `OverworldScene.applySuperpositionLeveling()`
  (re-applied on every `create()`, covering Continue, Bloch teleport, and the Hub door alike --
  the stat grant is world-independent and lives in `applySuperpositionUnlocks`, which pins
  every `playerStats` entry to `MAX_STAT`; the world-specific `playerHp` reset is
  `levelHpToWorld()`, which `create()` runs in both modes, not just this one).
  `OverworldScene.create()` calls `applySuperpositionLeveling()` immediately after grabbing
  `this.game.registry`, before any map-state read/generation and before
  `getPlayerMaterial(state)` -- the grant can seed `playerForm` itself (below), and both
  World 10's own map-shape dispatch and the player-material read need to see that seeded
  value already in the registry.
- `applySuperpositionUnlocks` grants every move a player can hold (`unlockedMoves =
  PLAYER_MOVE_IDS`, which leaves out the golems' decohered ones) and
  every passive (`passivesUnlocked = Object.keys(PASSIVES)`) plus every passive slot
  (`passiveSlotsByOwner[owner] = PASSIVE_MAX_SLOTS`), merges every `BUILT_WORLDS`
  entry into `visitedWorlds` (read by Feynman's/`BattleScene`'s Analytic-question eligibility
  and `HubScene.canResumeWorld`, not by Bloch -- see the candidate-pool point below), and
  unconditionally overwrites registry `discoveredMaterials` with one entry per
  `data/materials.ts`'s `allCrystals()` result, so the Hub's Qumatex (see "Qumatex" below)
  reads as fully discovered. That overwrite is unconditional rather than seed-once, because
  `discoveredMaterials` is a passive discovery log, not a player choice, so there's no prior
  pick it could clobber.
- For the guardians whose kit is "several unlocked, only one truly active" (Kondo, Franklin, and
  Dresselhaus and Majorana, who share `playerForm`),
  `applySuperpositionUnlocks` also seeds that one active slot to a random pick among the
  unlocked options, but only if it's still unset -- so a deliberate pick made at that
  guardian's own panel survives every later re-application of the grant: `kondoActiveMove`
  to a random one of `KONDO_MOVE_IDS`; `activePassivesByOwner[owner]` (for each
  `PASSIVE_OWNERS` entry, today just `'franklin'`) to random passive ids among that owner's
  own `PASSIVES` entries, drawn until no further one fits the `PASSIVE_MAX_SLOTS` slots
  (`passiveSlotsUsed`), where "unset" means no entry for that owner, so a loadout the player has
  emptied stays empty; and `playerForm` to a random pick from a pool
  coin-flipped between Dresselhaus's plain-crystal pool (`allCrystals()` filtered to
  non-hybrid) and Majorana's hybrid-result pool (`allCrystals()` filtered to hybrid) -- so a
  fresh Superposition save starts as a random ordinary crystal or an already-fused hybrid,
  not always the default starting `PLAYER_MATERIAL`. `andersonDopant` is not seeded here: a
  random non-hybrid crystal is rolled once, in `defaultSave(true)`, and `loadSave` reads a stored
  `null` back as the player's own "Remove". Feynman has no such single-active slot
  (every move he levels stands independently), so his version of the grant is unconditional
  rather than seed-once: every move id's `moveLevels` entry is set straight to `3` (max) on
  every application. That is the ceiling only -- the player's own pick of which tier to
  actually carry lives in `carriedMoveLevels`, which the grant never touches, so re-applying
  it on every world entry cannot stamp over a deliberate lower-tier choice.
- `HubScene.enterWorld()`/`doorLabel()` branch on `isSuperpositionMode()` to target
  `resumeWorld()` -- whatever world `mapState` actually holds -- instead of
  `highestUnlockedWorld()`, falling back to a fresh World 1 (`{ world: 1, regenerate: true }`)
  only when there's nothing to resume. This mode has no frontier world to walk to, since every
  rival has fallen from the start, and World 1 is where the walk through all of them begins -- Bloch (standing
  at World 2's own middle tile, or clicked as his own avatar in the Lab) is sufficient for
  world-to-world movement on its own regardless of whether this door has ever been used, per
  the candidate-pool point below.
- `showDresselhausPanel`/`showMajoranaPanel`/`showAndersonPanel` each swap their
  candidate pool -- `getDefeatedMaterials()` -- for the full pool (`allCrystals()`) when
  `isSuperpositionMode()` is true, rather than reading whatever's actually been defeated
  so far. Dresselhaus's list adds `PLAYER_MATERIAL` to either pool, always free, and it is the
  only one that does. `showBlochHub`'s own table always lists every `BUILT_WORLDS` entry
  regardless of mode
  (see "Bloch in the overworld," STYLE.md); what Superposition Mode swaps there is the
  *discovered* set that decides which rows show their real name versus `???` -- persisted
  `getVisitedWorlds()` filtered to `BUILT_WORLDS` in Story Mode, `BUILT_WORLDS` outright (every
  world reads as discovered) in Superposition Mode. This swap does not lean on `visitedWorlds`
  being pre-seeded by the grant above --
  even though `HubScene.create()`'s own call to `applySuperpositionUnlocks` already seeds
  `visitedWorlds` before any panel can open, checking `isSuperpositionMode()` directly keeps
  Bloch's hub decoupled from that seeding order, working immediately from the Lab on a
  completely fresh save regardless of which call site happens to run first.
- `showBlochHub`/`showDresselhausPanel`/`showMajoranaPanel`/`showAndersonPanel` each check
  `isSuperpositionMode()` directly (not the persisted `blochUnlockedWorlds`/
  `dresselhausUnlockedCrystals`/`majoranaUnlockedResults`/`andersonUnlockedHosts` lists) to
  treat every individual option -- every world, crystal, hybrid result, or host -- as already
  unlocked, the same way Skłodowska-Curie's own panel (`renderUltimateColumn`/`pickUltimateClass`)
  treats every
  quasiparticle class as already unlocked in this mode -- so toggling the mode back off doesn't
  leave any option permanently free sitting in the save.

**Contextual tutorial tips** (`data/tutorial.ts`'s `TUTORIAL_TIPS`/`TutorialTipId`/
`hasSeenTip`/`markTipSeen`): each tip fires once per save, right at the trigger site for its
own feature, not as one first-run sequence. `OverworldScene.showTutorialTip(id, onClose)` is
the shared entry point for six of the seven (`controls` on Overworld create, `encounter` in
`maybeTriggerEncounter`, `battle` in `startBattle`, `qumatessence` in `maybeCollectToken`,
`guardian` in `openGuardian`, `goal` in `maybeReachGoal`) -- it checks `hasSeenTip`,
and either calls `onClose` straight away (already seen) or renders the tip via
`showTipPopup` (`scenes/panels/tipPopup.ts`, which the tips of the edition use too) and calls `onClose` once the player dismisses it, so callers just
pass "whatever I was about to do next" and never branch on seen/unseen themselves. The
seventh (`lab`) fires from `HubScene.maybeShowLabTip` through the same `showTipPopup`, since the Lab
is the one tip that fires before an Overworld scene has ever been created. Both trigger sites
persist through the same
`markTipSeen` + `persistFromRegistry` pair.

**Full tutorial recap** (`data/tutorial.ts`'s `visibleTutorialPages(registry)` --
`scenes/panels/hubStations.ts`'s `showTutorialTopics`): a list+detail panel
(`scenes/panels/listDetail.ts`, STYLE.md's "List+detail
panels"), the same shape a guardian's own browsed panel uses, with a picture over the text ("Tutorial
pictures" below) -- the left column names each listed topic (`renderListColumn`, paginated once the set
outgrows one page; a topic's own short `listLabel` if `TutorialPage` carries one, its full
`title` otherwise, since the left column is only `200`px wide and a handful of topic titles
would otherwise collapse to a near-identical trimmed prefix), the right column shows the
selected topic's full title, picture and body, on as many pages as it needs (`addPageTurns`, the
arrows a list has too, here as the `columns.foot` beside Close). Selecting a row is a scoped update (see "A preview click
is a scoped update" below), not a panel rebuild: `renderListColumn`'s own `setSelectedId`
restyles the row in place and only the detail pane and panel chrome (divider, Close button,
background) re-render, tracked by `HubScene`'s own `tutorialSelectedIndex` (which topic, by its
index into the currently listed set) and `tutorialPage` (which page of the list), both reset in
`closeDialogue()` the same way `materialdexSelectedName` is. A page flip still
tears the panel down (`destroyPanel`) and rebuilds, since that changes which rows the list
itself shows. Only reachable
from the Lab's Tutorial station, not auto-triggered.

**Which topics that panel lists, and in what order** (`data/tutorial.ts`'s `TutorialPage.unlock`/
`visibleTutorialPages`): Story Mode lists only what the save has reached -- a `{ kind: 'tip' }`
topic once its own contextual popup has fired (`tutorialTipsSeen`), a `{ kind: 'guardian'; ids }`
topic once any of those guardians has been met (`metGuardians`, a list because a topic can cover
two guardians' takes on one mechanic and either can be reached first), a `{ kind: 'always' }`
topic unconditionally. Superposition Mode returns every topic, matching how
`applySuperpositionLeveling` treats guardians and passives as unlocked from
the start. An undiscovered topic is absent rather than listed locked, and this path never calls
`markTipSeen`, so browsing can't unlock a neighbouring topic or suppress a popup the player
hasn't reached. `showTutorialTopics` reads the list once per panel build and closes over it, so
the rows can't shift under a click. The Tutorial station itself stays ungated in `LAB_STATIONS`:
`maybeShowLabTip` marks `lab` seen on the first Hub `create()` before the player can click
anything, and `modes`/`settings` are `{ kind: 'always' }`, so the list has a floor of three rows
and can never open empty. `TUTORIAL_TIPS`' declaration order is the canonical order the game
reveals topics in and is what the panel lists them in; `npm run content-lint` enforces that
guardian topics follow it and that no topic is unreachable. A topic is added in `data/tutorial.ts`,
which the panel and the contextual popups above both read generically, and gets its picture in
`art/tutorialPictures.ts`, which the types ask for.

**Tutorial pictures** (`art/tutorialPictures.ts`): the picture over the text of each topic of that panel
(STYLE.md's "Full tutorial recap"). `PICTURES` has one `PicturePainter` for each `TutorialTipId`, and
`edition()?.tipPicture(id)` (`src/ultraquantum/tipPictures.ts`) one for each `TipId` of the edition, whose
pages have `uq-` before their id. Both are full `Record`s, so a topic without a picture does not compile. A
painter puts its objects around the middle of a container, inside the `Room` it is given, and builds the thing
with the function that the game itself uses for it (`guardianFigure`, `makeCrystal`, `makeBossCrystal`,
`drawTurnPreview`, `drawTouchPad`, `MeterChip.picture`, `drawSlots`, `makePortal`, `ringLayers`). What is large goes
through `oncePainted`. The detail pane is emptied with `killTweensDeep` first, so no picture goes on moving
after its page. `component-check`'s `edition: the tutorial pictures` draws each picture alone and measures its
painted pixels against the stage, at text sizes 1 and 2 and on a phone in Finnish, and looks for what is left behind.

**Story station** (`data/storyLog.ts`'s `storyLog()`/`storyLogIndex(registry)` --
`scenes/panels/hubStations.ts`'s `showStoryLog`): the Decoherence arc, re-readable in the order
a playthrough delivers it, as the same list+detail panel the tutorial recap uses. `storyLog()`'s declaration order is the chronology -- the premise, each
world's four chapters (`worldChapters`: entry history, the Decoherence's attack on it, its pass:
goal line and two-part rival taunt, and its release: the beat that follows the win; World 10
carries six, `world10Chapters`: its history, its reveal split in two at the middle seam of its
four-paragraph lore page 2, its pass, and the two screens between its finale's three stages, and
no release since it has no beat), then the ending and the two after-story chapters -- and
the panel lists all forty-six at every point in a playthrough. The pass and the release are two
chapters so that every chapter is one screenful of about the same length (STYLE.md's "Story
station"). A chapter the save hasn't reached keeps its row and
is masked to `'???'` in the dimmer `#6a7396` via `renderListColumn`'s own `labelFor`/`colorFor`
hooks, the same treatment Qumatex gives an undiscovered crystal and Bloch's table an unvisited
world, with its detail pane cut to one short line rather than a pane of question marks. Reach is
derived, never stored: `{ kind: 'tip' }` reads `tutorialTipsSeen`, `{ kind: 'lore'; world }`
reads `worldLoreSeen`, `{ kind: 'rival'; world }` asks whether that rival stands beaten in any
epoch unlocked (`epochProgressOf`), so beginning a new epoch masks nothing already read, `{ kind: 'epoch'; epoch }`
(the after-story's two chapters) reads `wasEpochCleared` of `data/epochs.ts` -- and Superposition Mode
reads everything -- so the station adds no persisted state and `defaultSave`/
`persistFromRegistry` are untouched. That derivation is also why the Settings station's Story
Screens row can be turned off without stranding a chapter: a skipped screen still marks its own
seen-field on the way past, so every chapter unmasks on exactly the schedule it would have.
The station always reads the Detailed tables, whatever the Text Length row says, since it is
where the full text lives. `HubScene`'s own `storySelectedIndex` (an index into
`storyLog()`, stable since the list never changes length) and `storyPage` track the selection and
list page, both reset in `closeDialogue()` beside the tutorial pair. Browsing never writes
`tutorialTipsSeen`/`worldLoreSeen`, so reading a chapter can't unlock a neighbour or suppress a
popup. To add or edit a beat, only the data it is assembled from needs touching -- `storyLog.ts`
authors no story copy of its own.

**Story plates** (`art/storyPlates/`): the picture that heads each reached chapter in the Story
station's detail pane, between the title and the text (`showStoryLog` calls
`makeStoryPlate(scene, entry.plate)` and adds `STORY_PLATE_H` plus a gap to its running `y`, so
the text's budget is whatever the plate leaves; `pagesOfParagraphs` cuts a chapter that needs more
into pages, `bodyPage` is the one that is shown, and `addPageTurns` puts the arrows under it. Every
chapter is set in the one size `STORY_BODY_PX`). One `PlatePainter` per chapter, keyed by the
chapter's `plate` id: `<world>-history`, `<world>-decoherence`, `<world>-pass`,
`<world>-release`, World 10's `10-record`/`10-stage2`/`10-stage3`, and `premise`/`ending`/
`after2`/`after3`. The painters live one file per world (`world1.ts` .. `world10.ts`, each
exporting `PLATES`, with that world's own earth pigments and the helpers only it needs), plus
`arc.ts` for the four chapters that belong to no one world; `index.ts` merges them and is the
only module the panel imports. `brush.ts` is what they share: the four common pigments and the
hand-made strokes (`handLine`, `handPath`, `handRing`, `dab`, `wash`, and `lozenge`, the sign for
the player's crystal). `slab.ts`'s `makeSlabPlate` draws the rock under a painter and the wear
over it, dimmed by `SLAB_LIGHT[world]` (the light rule), into one `Graphics` inside a
container that also holds an unfilled `Rectangle` the plate's size, so the container has real
bounds, and then flattens that `Graphics` into one texture with `art/bake.ts`'s `bakeLayers`
(key `story-plate-<id>`), so an open chapter costs one textured quad a frame rather than a few
thousand fills tessellated again each time. A painter takes `(g, r, rnd)`: the Graphics, the rectangle it keeps inside, and a
generator seeded by the plate's id; nothing in a plate uses `Math.random`, so a chapter shows
the same picture every time. To add a chapter, give its `StoryEntry` a `plate` id and add a
painter under that id in the world's file; a chapter whose id has no painter shows its text
alone. The story screens in play carry the same plates through the same call:
`OverworldScene.renderWorldLorePage` (one screen per `worldLoreScreens` entry),
`showStoryBeat` (`<world>-release`), `showFinalePanel` (`ending`, or `after<epoch>`), and
`BattleScene.renderStagePanel` (`10-stage2`/`10-stage3`, with `hasStoryPlate` choosing the wide
layout). `renderRivalTauntPage` carries none: its picture is the golem itself. STYLE.md's "Story
plates" holds the look and the rules a new plate is judged against.

**Qumatex indexes every crystal, not just discovered ones, as a two-column list+detail
panel.** `HubScene.materialdexIndex()` sorts `data/materials.ts`'s `qumatexEntries()`, which holds `allCrystals()` against
registry `discoveredMaterials` and adds the crystals of the edition that were met. `BattleScene.endBattle` counts the same
list for the line on the Qumatex after a first win (`neverBeaten`). `renderMaterialdexPanel()` sorts the index once, narrows it by
`materialdexTypeFilter` (a `MaterialType` or `'all'`), and renders the
left column as one clickable row per (filtered) entry -- masked to "???" when undiscovered,
long labels trimmed to an ellipsis against their own measured width (`fitListLabel`) rather
than wrapped -- paginated via `materialdexListPage` once the list outgrows one screen, same
sample-row-measurement technique `OverworldScene.renderPagedButtons` uses. The right column
renders whichever entry `materialdexSelectedName` points at (looked up by name, so it
stays valid across a list-page flip, and falls to the first entry of the list on a type-filter
change) -- crystal render, name, physics
blurb, masked the same way when undiscovered. This panel skips the `labPanelColumns` treatment
the Moves, Stats, Abilities and Settings panels use (above)
in favor of its own two-column list/detail layout, the same shape the Lab's own Tutorial
station also uses instead of `labPanelColumns` ("Full tutorial recap" above); its
own right-column crystal render already is a themed motif, so instead of reusing the station
row's own `makeQumatexMotif` icon (`art/labMotifs.ts`, a small 2x2 grid of tiny faceted gems,
planted beside the Qumatex button out in the room itself) the title line gets a small purple
prism icon of its own (`makeCrystal(this, 16, 0x9a6ad9, 'prism')`) planted just to its left.
Panel height is computed top-down from each
element's actual measured height (`renderMaterialdexPanel`'s running `y`, same pattern as
`hubStations.ts`'s `showStatsPanel`), taking the taller of the two columns before `renderWayOut` places "Close". The blurb is
wrapped by `aroundWayOut`, whose last lines end before the button, and its font shrinks in
whole-px steps (floor `9`) where a long entry would otherwise pass `PANE_FLOOR`. The Moves station wraps what it
says of a carrier the same way, in the middle of the column (`besideWayOut`'s `centred`).

**Plain single-column candidate lists share one pager: `OverworldScene.renderPagedButtons<T>`.**
Used by Anderson's second step (which move to learn from an already-chosen host) and Feynman's
own move-leveling list -- anywhere Superposition Mode's "every crystal/move" pool can
outgrow one panel and there's no crystal art worth previewing per row. Bloch's own destination
list used this too before its table+map rework (see "Bloch in the overworld," STYLE.md) --
its own left column is a `scenes/panels/listDetail.ts` table now, not this pager.
Takes the container/running-`y`/item array/current page/a `maxPerPage`
ceiling/label+onPick callbacks/an `onPageChange` callback (expected to rebuild the whole panel:
set the field, destroy `dialogueContainer`, re-call `showXPanel()` -- same pattern as every
other in-panel action) and returns the advanced `y`. **The actual per-page row count isn't
`maxPerPage` verbatim** -- it measures every candidate's own label for real at the current
`fontScale` (`ui/text.ts`), off-canvas and destroyed immediately after, and packs each page
until the next label wouldn't fit above the panel's own trailing footer, since a fixed
row count risks overflowing the canvas at the *default* text-size preset (1.5x, not 1x) once
Superposition Mode makes a long candidate list the common case, and a uniform single-line
estimate under-counts a page's real
height once a long, multi-word label (a crystal name, or a guardian-shop row with a cost
suffix) word-wraps to two lines rather than staying on one. The trailing `◀ Prev`/
`Next ▶`/`Page N/M` row (only rendered once the list needs more than one page) is a single
shared row, not a button row with the page label stacked underneath it -- reclaiming that
row's worth of height is what keeps a guardian whose avatar/intro text already leaves little
slack (Anderson) inside the canvas at the largest text-size preset. Each caller owns
its own page field (`andersonMovePage`), all reset in both
`create()` and `closeDialogue()` the same way `andersonSelection` is. Reuse this rather than a
bespoke row-count/shrink-to-fit calculation for any future plain candidate list that can grow
unboundedly and has no crystal art to preview.

**Candidate lists worth a two-column detail pane use the shared
`scenes/panels/listDetail.ts` scaffolding** (STYLE.md's "List+detail panels") whether or not
there's art to preview -- Dresselhaus's transmute list, Majorana's browse-by-hybrid-result list,
Anderson's own host-pick (first) step, and HubScene's Qumatex panel browse by *crystal*, the same
shape a *move*-browsing shop (Noether's Moves tab and Kondo's own self-buff step, see
"Guardians" above) also builds on, with a real battle-effect animation
(`art/moveEffectPreview.ts`) standing in for a crystal render. Bloch's own destination table
(`scenes/panels/bloch.ts`) builds on the same left-column scaffolding to browse by *world
number* instead, and its own detail pane opens with the Qumatuomi map (`art/qumatuomiMap.ts`)
fixed at the top -- rendered once showing all 10 worlds regardless
of the current selection, unlike the rest of the pane below it -- in place of the crystal-render-
plus-name block a crystal-browsing panel's own detail pane opens with, followed by the previewed
destination's own physics blurb/cost/status/confirm content;
see "Bloch in the overworld" (STYLE.md) for the full layout. The Lab's own Tutorial station
(`scenes/panels/hubStations.ts`'s `showTutorialTopics`, "Full tutorial recap" above) browses by
*topic* the same way, with no art and no commit step at all -- the detail pane is just that
topic's own title and body, selecting a row is the whole interaction -- reusing the scaffolding
purely for its paginated-list-plus-detail-pane shape, not for anything crystal/move-specific
about it. Landau's and Skłodowska-Curie's own panels use it too, with two rows each: a guardian
with only two things to sell still reads better as a short list plus one full-width pane than as
two half-width panes side by side, because the pane carries a full animation stage with an inline
quasiparticle picker under it and half a panel is not wide enough for that.
`renderListColumn<T>`
is this layout's own left-column pager: a
single fixed sample-row-height measurement (not `renderPagedButtons`' per-item real-height
packing) reserving two rows' worth of tail space for the caller's own trailing content plus two
more for its own Prev/Next/Page-N/M row (`addPageTurns`, at one height on every page), whether
or not that row ends up rendering -- the same
technique Qumatex's own left column always used, simpler than `renderPagedButtons`' two-pass
packing since a list+detail row is always just a plain crystal/hybrid/move/world name (no cost
suffix, since cost lives in the detail/status pane instead) and therefore always one line.
Selection here is
two-layered: `selectedId`/`onSelect` identify *which row is currently previewed* (a transient
field per panel -- `dresselhausPreview`, `andersonHostPreview`, `majoranaPreview`,
`noetherMovePreview`, `kondoMovePreview`, `blochPreview`, see above),
separate from
whichever *committed* two-step-flow field (`andersonSelection`) a panel
with an actual two-step flow already carries -- clicking a row (or, for Bloch, a map marker too)
only changes the preview, at no
cost; the right/detail column's own explicit confirm button is what actually applies the
guardian's mechanic. `insertColumnDivider` draws the line between the two columns once both are
known (inserted at container index 0, so it renders *beneath* every row/button -- Franklin's own
bespoke 760px two-column panel calls it too, with its own divider x, rather than hand-drawing a
second copy), `fitListLabel` is the shared ellipsis-trim-on-overflow helper, and
`renderDetailCrystalHeader`/`renderMoveDetailHeader`/`renderSelfBuffMoveDetailHeader`/
`renderCloudDetailHeader`/`renderPassiveDetailHeader` are the shared header blocks each guardian
panel's detail pane opens with -- a crystal render plus name for the three crystal-browsing
panels, a looping battle-effect animation plus name for the move-browsing ones, the same
animation centered on the player's own crystal for a self-buff move being cast (one of Kondo's
five, leveled in Feynman's pane or browsed at the Lab's Moves station), the player's crystal
wearing a cloud's persistent aura in Kondo's own panel, and wearing a passive's ground halo in
Franklin's panel and the Lab's Abilities station (Qumatex's own detail pane stays a separate
render since it additionally masks an undiscovered entry and appends a physics blurb). Both move headers take the
player's real Feynman `MoveLevel` (`getMoveLevel`) so a leveled move previews the same escalating
multi-trigger cascade a real cast plays.

**The way out of a panel** is the last call of a list+detail panel, `renderWayOut(scene, container,
columns, leftBottom, rightBottom, onClick)`, which takes where each column ends and gives back
where the panel's content does. "Farewell" and "Close" stand in the bottom right corner, and "Step
back" under the rows of the left column. A panel names its word once, in
`listDetailColumns(panelLeft, wayOut)`, and passes `columns` on: `renderListColumn` keeps a row
free for a button in the column and none for one in the corner, `renderStatusAndConfirm` lays its
last line out in the room beside the corner (`besideWayOut()`), leaving what it drew in
`columns.foot`, and `renderWayOut` sets that foot down to the corner where the list is the longer
column. A pane that closes without a foot, the stations, leaves `wayOutRoom()` free over
`PANE_FLOOR` in its own budget.
**`columns.floor`** is what keeps the lower edge in place while one goes through the rows.
`renderListColumn` sets it to `PANE_FLOOR` for a list of several pages. For a list on one page the
panel calls `standStill(scene, container, columns, top, panesOf)`, which measures the words of
every row (`nameLine`, `noteLine`) with a probe that is never drawn (`measureOnly`) and asks
`footHeight()` for the longest status with the longest button. So what a pane says is written as small
functions of the row (`statusOf(id)`, `labelOf(id)`), which the pane and `panesOf` both use. What stands
in a pane beside its words goes into `more`, and `heightOf()` measures a thing that is only drawn. A row that comes out taller
all the same moves the corner down once. `drawPane(scene, pane, draw)` is for a pane that can
outgrow the screen with a button on two lines: `draw(less)` is called a second time with the
pixels its picture has to give up, and the pane has to be in a container of its own. Bloch's map is
drawn once for all rows, so that panel asks `footHeight()` before it. Anderson's pending pick is no
list+detail layout: `renderCancelFarewellFooter` has "Never mind" in the middle and Farewell in the
corner through `toCorner`, as `renderFarewellFooter` has, and so do Stats, Settings and Title Screen. `component-check`'s
`__wayOutFaults` measures the corner in every panel, and its `every row` tests that the lower edge stands still, with a full save and with a young one.
The size of the way out and of the foot it compares with are measured once for the same words, text size and
language (`remembered`), so a panel that is drawn anew on each press measures no button again.

`DETAIL_STAGE_H` (`104`) and
`DETAIL_CRYSTAL_SIZE` (`44`) are the art-block height/crystal size the detail-pane openers
share by default (and Qumatex's own pane); `TUNED_MOVE_STAGE_H` (`144`) is the taller stage
Landau's and Skłodowska-Curie's tuned-move panes ask for. Both are fixed regardless of the text-size setting ("art, not
text").
`renderStatusAndConfirm` is the shared tail every one of
those panes closes with: the cost/status line plus an optional confirm button (omitted where
there's nothing to commit -- Dresselhaus's and Majorana's current form, Bloch's current or undiscovered world),
which answers a press on a dimmed button by a short swell of that line, and of the balance where
the line names a price, so the press is seen to be refused and the reason is where the eye goes,
parameterized only over the wording, the dimmed-when-unavailable flag, and two per-panel spacing
knobs (`statusCap`, Anderson's tighter `1.1`; `gapAfterStatus`, Bloch's tighter `4`) plus
`maxBottom`, the line the bottom edge of a button with a row of its own may not pass, which only
the map menu sets. Its button
is drawn at the full dialogue-button size (`13 * fontScale`, what Farewell beside it
reads at). Beside the corner a long label ("Learn Heavy Fermion Eruption") has two lines, and the
button is shrunk only for a word wider than the room. In a row of its own it is shrunk in
whole-pixel steps until its label fits on one line and, where `maxBottom` is given, clears that
line. It is never below `CONFIRM_FLOOR_SCALE` (`1.3`). The button takes no press inside the press grace (see "The press
grace" under "Input"), which a caller arms with `armPressGrace()` once its rebuilt panel is up. A
caller arms it where its commit leaves another button in the same place, since the
second press of a double click would land on that one: Franklin's four, Kondo's Learn, Feynman's
streak. Noether's stat points do not arm it, so they can be bought in quick succession.
`LIST_DETAIL_PANEL_W`
(`720`) is the panel width every list+detail panel uses.

**A preview click is a scoped update, not a panel rebuild** in Dresselhaus's, Anderson's,
Majorana's, Kondo's and Bloch's panels, and in the Lab's own Qumatex, Moves, Abilities, Tutorial and Story stations -- follow this in
any new list+detail panel. Each of the five guardian panels opens by building its avatar/intro/
list rows once into the panel container, plus two sub-containers: a `chromeBlock` added *first*
(so the divider, the way out and the panel background inside it render beneath everything added after)
and a `detailBlock` for the right-hand pane; Tutorial's own `showTutorialTopics` follows the
same `chromeBlock`/`detailBlock` split, just with a heading/hint line in place of a guardian
avatar and intro quote. Clicking a row calls `renderListColumn`'s own `setSelectedId` (restyles the two
rows that change, each drawn once -- row heights are fixed, so nothing re-measures) and re-renders only
`detailBlock` plus `chromeBlock`, whose height depends on it. Bloch's Qumatuomi map is the
strongest case: its coastline, islands and markers are built once and only the selection ring
(its own `ringBlock` *inside* the map's container, so it shares the map's local coordinates)
moves. A commit -- a purchase, a transmutation, a page flip -- still tears the panel down via
`destroyPanel(scene)` and calls `showXPanel` again, since those change what the list itself
shows; Tutorial has no purchase/transmutation step, only a page flip ever rebuilds it.
`destroyPanel` is the shared teardown every rebuild goes through: it runs
`art/crystals.ts`'s `killTweensDeep` over the whole container before destroying it, since
Phaser's own `destroy()` leaves tweens targeting a dead object running and a panel is full of
infinitely-repeating ones (the guardian avatar's bob, `makeCrystal`'s per-shard sparkles, a
hybrid halo's glow, Bloch's ring pulse) -- Tutorial's own panel carries none of those, but calls
`destroyPanel` on every rebuild anyway for the same "safe even with nothing to kill" consistency.
Noether's Moves tab rebuilds through `destroyPanel` on
a preview click too: its detail pane renders no crystal at all, and its animation preview is a
`moveEffectPreview.ts` chain that carries itself across the rebuild on its own (restarting only
when the shown move changes), so a scoped update would buy it much less than it buys the five
guardian panels above.

## The Ultraquantum edition

`src/ultraquantum/` is fetched only when the switch is turned (`data/edition.ts`). Other code asks
`edition()` and imports nothing but types from there (content-lint, check 21).

- `rules.ts` has every number of the edition, without Phaser. Tune here, and look at the result with
  `node scripts/quantum-sim.mjs` (the last part of `npm run balance-sim`), which plays the wild fights.
- `road.ts` holds the two roads: `roadIsEarned`, `roadIsOpen`,
  `changeRoad`, `guardianStands`, `beginNextQuantumEpoch`,
  `chooseQuantumEpoch`, `lastLabIsOpen`. A quantum epoch that is not walked waits in
  `UltraquantumProgress.epochs`, and `quantumRoadOf` reads any of them.
  `blochTabs.ts` has the pages of Bloch (`blochPages`), whose buttons `addPageButtons` of `pageTabs.ts` draws
  in his header, and the page of the way to the last Lab. The table itself is `scenes/panels/bloch.ts` for both roads, and `blochRoad` of the host says
  which one is shown. The road that is walked has its state in the registry's `rivalDefeated` and
  `visitedWorlds`, and the other one waits in `UltraquantumProgress.away`, so the gates, the door of the
  Lab and Bloch's table read one place on both. `onQuantumRoad(registry)` in `data/edition.ts` says which
  one is walked, and `OverworldScene.quantum` keeps it for the scene.
- `story.ts` has every chapter of the edition as a `Chapter` with an id. `markTold` puts the id into
  `told`, and `OverworldScene.showChapters` shows a list of them one after the other.
- `lab.ts` has the ways between the lands: `enterUltraworlds` (through the portal, or by the button of the map),
  `openLastLab` and `enterCore`.
- `risen.ts` and `mountain.ts` are what stands in the sea behind the map of World 10 (see "The two shores").
  `labHouse.ts`'s `paintWholeHouse` paints the front and both wings in one, so the far house has the shape of the near one.
- `challengePanel.ts` is the panel of a mirage before the fight, which tells the rules of its life at every
  mirage, so the Brief tip that comes before it the first time leaves them out, and `aiGuardian.ts` draws the two
  forms of a guardian. Whoever shows a real guardian calls `guardianFigure` (`art/guardians/figure.ts`)
  and not its avatar builder, so that the ultraquantum form appears by itself.
- `worldNames.ts` holds the names of the ten Ultraworlds. What shows the name of a world to the player calls
  `nameOnRoad(world, quantum)` (`data/edition.ts`), which gives the name on the road that is meant:
  `OverworldScene.nameOf`, the door of the Lab, Bloch's panel and the overlook's map. The story log is of the original
  road and calls `worldName`, and the golem pages of the notebook call `ultraworldName`.
- `look.ts` holds the light of the ten worlds. `OverworldScene.init` chooses `light` (`WorldLight`, null on
  the original road), `lookOf` gives the `WorldLook` of the scene, and a fight gets it through
  `BattleInitData.light`. Nothing that draws reads the registry for it. `WorldLook.layer` makes a `LandLayer`
  with the program of `landPaint.ts`, which is built from `landVertex` in `terrain/landMesh.ts`, and `follow`
  takes the camera of a frame. `quantumSky.ts` (with
  `paintAurora`) and `hillLight.ts` paint once. `mapLook.ts` is the look of the country on the
  map (`CountryLook` in `art/qumatuomiPaint.ts`), and `titlePicture.ts` paints the sky and the lower half of the
  title, which `TitleScene.drawBackdrop` puts together and builds again when the version changes. It also paints what
  stands between the words, which `redrawContent` lays out anew each time: `paintTitleLine` (the line under the name, one
  image whose `name` is what it says) and `paintWordsShade`. `TITLE_LOOK` holds what `TitleScene` takes from the
  picture for what it draws itself. What the CPU
  draws takes `look.held` as its air, and the program turns this into the air of the frame. `lookOf` returns
  null where the card cannot build the program, and the scene is then the original one. No code of a frame
  may ask the card a question such as `gl.isProgram`, since the frame then waits for the card.
- `aura.ts` is the Ultraquantum Aura: `ownsAura` (after the ending, or in Ultraposition Mode), `wearsAura` (`UltraquantumProgress.permanent`),
  its texts in `AURA`, and `addAura`, which puts the whirl around a crystal once its film is painted. `HubScene` and
  `OverworldScene` call it in `dressPlayerCrystal` each time that the crystal is drawn, `showAbilitiesPanel` lists it, and
  `showRingPanel` in `ringPanel.ts` switches it. They all ask through `edition()`, so the original game has none of it.
  The golem of a road gets its whirl from `addGolemAura`, and the light that holds its grains from `golemLight`, which every caller of
  `makeBossCrystal`, `makeBossIcon` and `paintBossAhead` hands on as `light` for a golem of the edition (`golemLight` in both scenes), since the pictures of a golem are
  kept by it too. The many enemies of a map get theirs from `addCrowdWhirl` in `whirl.ts`
  (`addCrystalSprite`, `LabLand.figure`), which turns the ones in sight with one listener for each scene and no tweens.
- `crystalRing.ts` has the ring of an ultraquantum crystal, painted once per colour and shown as two images. `addFormRings`
  puts what the player's own crystal shows around it, `dressPlayerCrystal` and the Stats call it through `edition()`, and
  `battle.ts` hides it while the whirl is there. The offers in `upgradePanel.ts` use `addCrystalRing` and
  `addGuestRing`. The guest of a doped crystal is found by its name `GUEST` (`art/crystals.ts`).
- `lab.ts` has the ways through the last part: `openLastLab` into the land of the last Lab, `enterCore` through
  its great ring (to the ending if it was not seen after a won fight, else over `ringPanel.ts` for whoever owns the
  aura, and the chapters not yet told, into the fight), and `startLastFight`. `OverworldScene.enterCore`
  calls it on the ring's row and at the prompt before it, and keeps the tile before the ring, where a fight comes
  back to. The scene of the ending and the music (`scores.ts`) join the game when the Lab is first opened.
- `labLand.ts` is the land of the last Lab as `OverworldScene` walks through it. `OverworldScene.lab` holds the
  `LabLand` of the visit, made in `init` when `openLastLab` asks for it or when the player comes back from a
  fight in it, and `apart` says that the scene is this land or the one behind a portal, with nothing of a
  world's road. `LabLand` answers what is blocked, who stands beside the player, what is scattered and what is
  said, and keeps the tile in `UltraquantumProgress.land`. `mapState.lab` is there only during a fight and
  carries the map of the road (`outside`). Its parts are `labMap.ts` (the fixed plan, a fork, with `laneOf` of a
  corridor, without Phaser, so `mapgen-check` can test it), `labCountry.ts` (biome, joints, the lines of the fork on the floor, frost, and the fronts
  and low lights outside), `labWalls.ts` (`LabWalls`, the low walls between the corridors, the outer walls and the lines of
  light, drawn on each frame as one `FastGraphics`, and `drawEndWall`), `labScenery.ts` (the front of the house,
  instruments, lamps, ceiling and ring, moved on each frame), and the paintings `labHouse.ts` (front and wing
  on one sheet, the sky over them, and `wave`, the field of the two waves), `labInstruments.ts` and `labRing.ts`, which use the
  strokes of `art/labRoom.ts`. `ringLayers` of `labRing.ts` says what the ring is put together of, for the
  corridor and for its picture at the Tutorial station. A ground of the theme `rock` keeps square corners (`contourSteps`'s `square`), and
  a fight on it clears a rectangle (`arenaLand.ts`).
- A land that is no world's own hands the arena a `Country` (`scenes/battle/arenaLand.ts`) with what stands in
  it. `TerrainSource.marks` are lines on the ground, triangles of the land like the rest of it.
- `labScenery.ts` keeps the batches of the card few: what is behind the land and what is on it use a pipeline
  each (`farAirPipeline` and `airPipeline`), an instrument that hides nobody lies under all that stands on the road, and a
  figure of the ten adds no light to the picture. The front of the house uses the pipeline of the figures, since it has to
  hide them, and everything inside that the door does not show is left out while it stands.
- `lastPlan.ts` decides what the last opponent throws in each swing, free of Phaser like `guardianPlan.ts`, and
  `lastFight.ts` gives it the quasiparticle and the name.
- `lastFight.ts` holds the rules of the
  three stages: BattleScene runs the rounds and asks `uq.last` what the opponent hosts, throws and keeps of its
  life, and `LastHost` is what the fight asks of the scene. `thought.ts` is the figure of the
  second stage (`call` lights its three nodes, `grow` follows its life). Its nodes move by a formula of the time
  (`turnsAt`, `place`), so `choose` looks ahead for the one that stays longest in a free place, `passOn` lets a light
  run on before its node is covered, and `placeOf` is where a light is now. What covers the screen it asks of the
  fight (`LastHost.covered`, `BattleScene.coveredByHud`, `Nameplate.box`). Its `gather` takes what is left of it
  (`remains`) into the wings of the third. `mind.ts` is the figure of the third. Both are painted step by step
  ahead (`paintThought`, `paintMind`) and removed with the scene (`dropThought`, `dropMind`). After them come the
  figures of the ten and their halo (`paintOrbitsAhead`, `paintHalo`), in the size of the ring during the first
  stage and in the size of the ending during the third. `LastFight.stand` brings a stage in with one thing to a
  frame (`inTurn`): the body, the flight of the crystals, the screen of the fight, the music, the ten.
  Each world has two pictures of its feathers and of its plume, closed and lit, and only one of them is drawn at
  rest. `worldColor.ts` has the colour of each world in the last fight, `golemSheet.ts`
  paints the nine golems of the ending on one sheet, `orbits.ts` moves the ten guardians, in a
  ring around the wheel (`meter.ts`) or in wide orbits in the ending, `lastArena.ts` is the ground and
  `camera.ts`'s `setRestCamera` keeps the camera further back. `ending.ts` is the scene from the answer to the
  page, and `chapterPanel.ts` the panel of its chapters. The won fight leaves the painted ground for the ending
  (`leaveLastArena`) and the pictures of the third figure, which `dropMind` takes at the end of the ending. The first field
  is made ready in `Ending.paintAhead`: its landmarks one in a frame while the picture is still white (`paintLandmarkAhead`),
  and its land (`readyArena`), the golems and the ten while the answer is told. `paintLastFightAhead` has the golem and the
  whirl of the first stage painted while the chapters or the panel at the ring are read (`enterCore`), and the film of
  that whirl stays for the next try.
- `UltraquantumBattle.hold()` is the state that does not end: for a player whose state is permanent, and in
  the third stage of the last fight. It draws the move menu again, since the menu of a fight is drawn before `begin()`.
- `guardianPlan.ts` decides what a mirage does and is free of Phaser, so `scripts/quantum-sim.mjs`
  plays the same plan as the game. `guardianFight.ts` shows it, asks the ordering questions of its world
  (`showOrderingQuestion`) and implements `Foe` (`foe.ts`), the interface of any opponent that is not a crystal. A right answer calls
  `BattleHost.skipFoeSwing`, there and in `lastFight.ts`, and `runNextSlot` lets the next swing of the opponent pass. `slotBar.ts` draws its bar and `finale.ts` has the stages of World 10.
  BattleScene only asks `this.uq`. A golem away from a gate, as the one behind a portal, has
  `uq.atGate = false` and writes no `rivalDefeated`. The numbers stand in `rules.ts`.
- `scenes/battle/meeting.ts` plays the talk before a last fight on top of the arena that stands already
  (`playMeeting`). BattleScene gets the lines as `BattleInitData.meeting`, holds `turnLock` (taken before `uq.begin`, so the first
  note of the edition waits for the end of the talk) and the score meanwhile, and keeps in
  `endMeeting` what ends it at once, which the check scripts call too. The original game has the lines in `data/story.ts` and the edition in
  `ultraquantum/story.ts` (`startLastFight` chooses the long or the short one). `adaptedMet` in the registry is not saved, and another
  mode or a new run removes it (`TitleScene`), so The Adapted says everything once for each run each time that the game is opened.
- `notebook.ts` puts the pages of the edition behind those of `data/storyLog.ts`, and `numbered` there gives each chapter its number. A row can have `versions`
  (tabs, `pageTabs.ts`) or be `empty`. The talk before the last fight is cut into chapters by `TALK_PAGES` (`story.ts`), and
  `startLastFight` marks it told whether it plays or not. `plates.ts` paints their pictures.
- `roadNotes.ts` lays the notes of the surveyor on the road, says a guardian's line in passing (`story.ts`'s
  `passingLine`) once the player has left them behind, and has the lines that differ there. A page can still be
  open at the pass, so `layRoadNotes(scene, world, farEdge)` gets the scene's line at the far edge and hangs each page under it.
  A page is told as it opens, and one that is empty at first (`later`) once its line stands on it, so that a player who leaves
  before finds it again. `portals.ts`
  holds the golem behind a portal and its reward, `recipes.ts` the parts, and `portalLand.ts` makes the area
  without Phaser, so `mapgen-check` can test it. `OverworldScene.place` says that the scene is such an area,
  and `into` that it is being entered. `BattleInitData.portal` names the hybrid.
- `fibonacci.ts` adds the Fibonacci hybrids, their class and their aura to the tables of the game when the
  edition is fetched. A class that exists only there is an `EditionClass` (`data/types.ts`). Its crystals are
  in `EDITION_CRYSTALS`, which `findMaterialByName` searches last and `allCrystals` leaves out. The lowest sheet
  of one has the look of the parent, or that of `lowest` where the parent is not the fractional region.
- `tips.ts` has the tutorial tips of the edition (`TIPS`, the Detailed and the Brief text of each). What was met
  is `UltraquantumProgress.tips`. `tellTip(scene, id, then)` shows one before `then`, and `then` runs in any
  case. `labTip` and `entryTip` say which one is due, `openOnOffers` of `upgradePanel.ts` says whether a guardian opens
  on its ultraquantum offers, whose own tip follows the button Farewell or the change of the page, `UltraquantumBattle.explain` shows one in a
  fight with the turn kept (`showNote` of `orderingPanel.ts`, and for the third stage of the last fight only
  after `LastFight.onceSeen`), and `tipPages` gives the pages of the Tutorial
  station. Both read `tipOf`, which has another text for the Ultralab in Ultraposition Mode.
  `tipPictures.ts` has the picture of each page there ("Tutorial pictures" above).
  A guardian's own tip has the id of the guardian. A save that a test starts has `tips: ALL_TIPS`, so that no
  tip stands in its way.
- `ultraposition.ts` fills the save of Ultraposition Mode, and draws the quasiparticles of a new one.
- `start.ts` starts a run after Epoch 3 for the checks (`finishedOriginal` is its save).
- `progress.ts` reads and writes what a run has of the edition (`UltraquantumProgress` in
  `data/edition.ts`, with its sanitizer `progressFrom`) and answers what follows for an attack:
  `hasQuantumForm` (the player owns it), `throwsQuantum` (and has chosen it, since `UltraquantumProgress.normal`
  lists the moves that are in their normal form, and `chooseForm` changes it), `meterCost`, `quantumLevel`, `quantumName`,
  `formFact` (the line of a pane, in the form that the move has now). An upgrade is kept under `upgradeKey`, the move
  id, with the quasiparticle behind it for an Analytic attack or an Ultimate. The player is an ultraquantum
  crystal while `form` is the name of the present form, and the same holds for `impurity`.
- `upgrades.ts` lists what each guardian offers (`SHELVES`, one `Offer` for each row, with its price and its
  `take`), and `upgradePanel.ts` shows any of them in one list+detail panel. `renderGuardianHeader` asks
  `edition()?.guardianPages` and draws a button for each, so every guardian panel gets them without knowing of it. A new offer is a new
  row in `SHELVES`. An offer with `form` has the switch of that move under its picture, and `inItsForm` shows the move in the form it has.
  `openHybrids` gives the Fibonacci hybrids to Majorana's ordinary panel in Ultraposition Mode.
- `moveForms.ts` has the switch between the two forms of a move: `addFormSwitch` for `upgradePanel.ts`, and through
  `edition()` for `showMovesPanel` of the Lab `addFormRow` (the switch, or the line that names the guardian who
  can give the form), `quantumMove` (name, fact, level and animation of a move that is thrown in its ultraquantum
  form, null for any other) and `FORM_HINT`. The Lab and the menu of a fight both ask `throwsQuantum`, so they agree.
- `moves.ts` puts Maelstrom and Cataclysm into `MOVES`, the two id lists and the shape tables when the switch is
  turned on, and takes them out again. `Move.cost` is their price, which Landau, Skłodowska-Curie and
  `feynmanLevelCost` read. `RIVAL_ANALYTIC_IDS` and `RIVAL_ULTIMATE_IDS` are the original pairs, for the enemies.
- `battle.ts`'s `UltraquantumBattle` holds the meter and the state of one fight. `BattleScene` makes one
  in `init` when its data say `ultraquantum: true` (`this.uq`, null for any other fight), gives it a
  `BattleHost` in `create`, and asks it where a rule applies: `attacks()` for the first page of the move
  menu, `canPay`/`pay`, `power()` in `resolveHit`, `enemyThrowsIt()` in `opponentAction`,
  `betweenSlots()` in `runNextSlot`, `finish()` in `endBattle`, before the player's life is saved. `finish()` writes
  the essence and the beaten crystal and returns the stake.
- `essences.ts` has `essenceName` ("Magnon essence", translated as a whole, one name for each quasiparticle in
  `names.json`) and `addEssencePage`, the second page of `showStatsPanel`.
- The menu writes the ultraquantum form of an attack as its id with `UQ` in front, so `addMoveButton` and
  `moveButtonContent` take a row id. `resolveHit`'s last argument says that a hit is ultraquantum. Then only
  a cloud with `ActiveStatus.ultraquantum` and the passives of `holding()` protect the defender.
- `meter.ts` draws the chip, `orderingPanel.ts` the question, `orderingQuestions.ts` holds the questions
  (`order` is the right order, `why` the explanation, and `nextQuestion(world)` leaves out the ones that a mirage of that world asks itself), `whirl.ts` paints the aura as a film (one path, `inflow` over the ground and `wide` up the flame, that its streams, ribbons and rings go along)
  (`paintWhirlAhead` does it for the enemy while the panel before the fight is read),
  `sound.ts` the sounds of the state and of the attacks, `trial.ts` starts the trial fight, the attack show and the
  trial Lab, and `start.ts` a run after Epoch 3, all for the checks only.
- `attacks.ts` has the ultraquantum animations and their shared parts (`playHiggs`, `LitArena`), and
  `cataclysm.ts` the one of Cataclysm, with its `rose.ts`. `shaft.ts` paints the shaft of light of all of them, and the light inside the flame of the state. Each is one timeline in
  milliseconds: `timeline()` runs a single counter, fires the beats and places every part from the time
  alone. They are listed in `ANIMATIONS` of `animations.ts` under their move id, and
  `resolveHit` then plays it through `UltraquantumBattle.playAttack` in the place of `playAttackEffect`.
  It has to call `onImpact` once, at the last wave, and `onComplete` with the camera back.
- `fronts.ts`'s `Fronts` draws all the wave fronts of one plane, ground or sky, as one strip of triangles,
  so a frame pays for one drawing. `camera.ts` moves the arena's camera inside `WIDE`, `attackMist.ts` lays
  the mist over the land, one small soft picture whose strength follows the zoom, `wideArena.ts` lays
  the mirror images of the backdrop around it, with the plain colour of the sky's top (`skyEnd`) over the upper ones, and takes its new texture on `REBAKED` (`art/bake.ts`), as
  everything that shows the texture of a bake has to, and `BattleHost.hudApart` splits off the HUD's camera.
  The land past the right edge is `BattleScene.paintBeside`, steps that `WideArena.goOn` takes in slices while the player has the
  menu, and never during an attack. `landBeside` (`scenes/battle/arenaLand.ts`) moves the edges of the painted land
  (`projection.ts`'s `frame`, which every cull and every full-width fill of the terrain reads, instead of 0 and `CANVAS_W`), works
  out wider heights and rows on a copy of the plan and draws the layers, each in a frame of its own with the layers out of view (`outOfView`).
  `aside` puts back the size of the map, the heights, the edges and the kept rows (`keepLands`) after every step. The
  sky goes on by `SkyPaint.beside`. The mirror image stands there until it is ready.
  A fight that rests at another zoom says so through `UltraquantumBattle.restsAt` (`settleArenaZoom`), and the camera returns to it.
- `forms/` holds one short file for each of the other attacks. `perform.ts` has the type `Form` (times, waves,
  camera, song, `compose`), the class `Kit` with the parts to compose from (`waves`, `ring`, `hoop`, `beam`,
  `image`, `over`, `clearOf`), and `perform`, the common timeline. A new form is one file and one line in the
  table of `forms/index.ts`, keyed by move id, which `animations.ts` spreads into `ANIMATIONS`. The song of a form
  is data in its file, played by `playGatherSong` and `playStrikeSong` of `sound.ts`. The sound of the attack itself,
  its ordinary cue with the layer of the edition, is `quantumCue` of `sound.ts`.
- `pen.ts` is the pen of a form: `line` and `mark` fill one strip per frame, with room for 4800 pairs of
  corners, and on Canvas they are stroked. `art/strip.ts` draws a strip of light in one pass, body and white core
  together, through its own pipeline, which the title makes ahead (`makeStripPipeline`).
  `swirl.ts` builds the sheets of Maelstrom on it and draws only the lit rows.
- An `Offer` can have a `group`, the attack whose heading its row stands under, and `levels`, which stands the row
  of levels in the pane (`renderCarriedLevelRow` of `panels/feynman.ts`). An ultraquantum attack has levels of its own:
  `levels` in the progress is what it has earned and `carried` what the player throws it at, read by
  `quantumLevel`. `passiveStanding`, `makePassiveActive` and `setPassiveAside` of `panels/franklin.ts` serve both pages of Franklin.
- `smallStage.ts` plays the same animations in the pane of a guardian's panel. It is a scene of its own over
  the panel, `UltraquantumStage`, whose camera has the stage as its viewport and is held (`holdCamera` of
  `camera.ts`), so an animation cannot move anything of the panel. Its `Stage` says `shown`, and then
  `dipScore` of `sound.ts`, through which every ultraquantum animation lowers the score, leaves it alone. It lives as long as the zone that
  `upgradePanel.ts` puts into the panel, and sleeps in between. `renderMoveDetailHeader` takes it as `play`.
- `upgradePanel.ts`'s `CHOICE` names the field and the list page where each ordinary panel keeps its chosen
  row, so that both pages of a guardian stand on the same one. The row of a crystal has its plain name, as on the
  ordinary page, and the formula is in the title. component-check's `edition: the full panels in Finnish on a phone`
  measures the fullest of these panels where the words are longest.
- `show.ts` is the attack show, for the checks: the arena of the trial with a list of the moves
  that have an animation in the place of the menu, for either side. component-check's `edition: every attack
  has its animation` plays all of them for both sides, and fails when one is missing from the list, strikes
  twice, finds no room in the pen, or leaves something behind. Cataclysm
  is not in `MOVES`, since the tables of the original docs and the Qumatex are made from it.
- What a run keeps of it is `SaveData.ultraquantum`. Both versions write to the same slot, and every other
  field of a save is one that the original game can read: `oneRun.ts`'s `layAside` moves what only the edition
  knows, and the ultraquantum road while it is walked, into `ultraquantum.aside` on each write, and `takeUp`
  brings it back on each read while the edition is on. The original game hands `ultraquantum` on as it is. A
  new id of the edition that a run can hold has to be in `own()` there. Trials and
  Ultraposition Mode have slots of their own (`saveSuffix()`).

## Save schema

`data/save.ts`'s `SaveData`: `epoch: Epoch` (1-3, which pass over the ten worlds the run is on,
clamped by `clampEpoch` on load and on every persist), `epochUnlocked: Epoch` (the highest ever
begun, never below `epoch`) and `epochProgress: EpochProgressMap` (`rivalDefeated` and
`visitedWorlds` for every epoch other than the current one) and `clearedEpoch: number` (the highest
epoch that was cleared when a rival of it was stood up again, else 0) -- all four read and written
through `data/epochs.ts`, see "Epochs" -- `playerStats: Stats`, `visitedWorlds: number[]`
(the current epoch's),
`defeatedMaterials: DiscoveredMaterial[]` (written by `BattleScene.endBattle` on an ordinary
wild win, same "not for rivals" rule as `discoveredMaterials`), `playerForm: Material | null`
(round-trips a *whole* `Material` object through `JSON.stringify`/`localStorage`, so the
player's *current* form -- hybrid or not -- survives a reload for free; there's no separate
history list of past Majorana fusions, every visit to his panel recomputes which hybrids are
reachable fresh),
`tutorialTipsSeen:
string[]` (which contextual tips have fired; also what gates those topics in the Lab's
Tutorial station in Story Mode -- see "Which topics that panel lists, and in what order"
above), `superpositionMode: boolean` (Story Mode is just its `false` state -- see "Story
Mode vs. Superposition Mode" above; also the routing key `saveKeyFor()` uses to pick which of
`data/save.ts`'s two localStorage slots a given read/write belongs to, forced by `loadSave()`
to always match the slot actually read rather than trusted from the stored blob),
`encounterDensity: number` (one of
`data/settings.ts`'s `DENSITY_PRESETS`, set via the Lab's Settings station),
`musicVolume: number`/`sfxVolume: number` (same station's Sound category, each the gain of its own
bus, `MusicEngine.setVolumes`),
`musicStyle: MusicStyle` (same category, one of `data/settings.ts`'s
`MUSIC_STYLE_PRESETS` -- which of the two soundtracks, `audio/music.ts`'s `SCORES` or
`audio/modernScores.ts`, `MusicEngine` draws from, applied immediately via `music.setStyle()`),
`difficultyTier: DifficultyTier` (same station's Gameplay category, one of `data/settings.ts`'s
`DIFFICULTY_TIER_PRESETS` -- B.Sc./M.Sc./Ph.D., `data/balance.ts`'s `DIFFICULTY_MULTIPLIERS`
scaling `enemyStatsForWorld` -- read live by `BattleScene` at the start of every
fight rather than cached, so a change applies to the very next battle),
`tutorialTipsEnabled: boolean`/`storyScreensEnabled: boolean` (the Settings station's Story
category: whether the contextual tips and the story screens stop play. Off suppresses the
screen only -- each trigger still marks `tutorialTipsSeen`/`worldLoreSeen`/`storyBeatsSeen` on the
way past, so the Tutorial and Story stations unmask on the same schedule either way and hold the skipped
text. `storyScreensEnabled` is the one setting whose default depends on the slot, which is why
`defaultSave(superposition)` takes the flag: on in Story Mode, off in Superposition Mode, where
the story has been told), `storyLength: StoryLength` (same category's Text Length row, Brief or
Detailed story screens and tip popups, read at the moment a screen opens),
`kondoActiveMove: string | null` (which of
`data/materials.ts`'s `KONDO_MOVE_IDS` is currently
usable in battle, `null` until the player picks one via `scenes/panels/kondo.ts`'s `showKondoPanel` -- see
"Guardians" above; the other two bought-but-inactive Kondo moves, if any, still live in the
ordinary `unlockedMoves` list, this field only tracks which one currently passes
`getBattleMoves`' extra filter), `passivesUnlocked: string[]` (every passive ever bought, flat
since passive ids are globally unique across `PASSIVES`),
`activePassivesByOwner: Partial<Record<PassiveOwner, string[]>>` (which passives are currently
equipped, per owner, oldest-equipped first -- `data/passives.ts`'s `PassiveOwner`/`PASSIVE_OWNERS`,
the "several unlocked, a few active per owner" shape `kondoActiveMove` has with one slot, see
"Guardians" above; an entry in `MIGRATIONS` carries a save's single-id `activePassiveByOwner` across as a
one-entry list, plus the one slot its holding implied) and `passiveSlotsByOwner:
Partial<Record<PassiveOwner, number>>` (how many passive slots have been bought for an
owner's kit, `0` when absent; every active passive takes `Passive.slots` of them),
`moveClassTuning: Partial<Record<string, MoveClass>>` (which quasiparticle a given tunable move
is tuned to, by move id -- shared by Landau's two Analytic moves and Skłodowska-Curie's two
Ultimate moves alike, since it's keyed by move id, not owner; an id missing from this map is
"untuned," `data/materials.ts`'s `getTunedMoveClass` falls back to the move's own default
`'phonon'` class), `ultimateClassesUnlocked: Partial<Record<string, MoveClass[]>>` (which
quasiparticle classes have been paid for, per Ultimate move id -- `data/materials.ts`'s
`ULTIMATE_CLASS_UNLOCK_COST`, see "Guardians" above), `rival9Type: MaterialType | null` (World
9's rival's randomly-rolled type, `null` until the player first reaches World 9 --
`OverworldScene.resolveRival9Type` rolls and
caches it via `data/materials.ts`'s `rollRival9Type`, see "Rival/boss fights" below),
`andersonDopant: string | null` (the crystal name currently doped in via Anderson's panel, `null`
until first picked -- see "Guardians" above), `blochUnlockedWorlds: number[]`/
`dresselhausUnlockedCrystals: string[]`/`andersonUnlockedHosts: string[]`/
`majoranaUnlockedResults: string[]` (which individual *options* of each of those four
guardians' abilities have been paid for at least once -- `data/materials.ts`'s
`BLOCH_DESTINATION_COST`/`DRESSELHAUS_TRANSMUTE_COST`/`ANDERSON_DOPE_COST`/
`MAJORANA_FUSE_COST` -- a world number/crystal name/host name/hybrid-result name present in
the matching list is free from then on, one absent still costs qumatessence to pick again; see
"Guardians" above and "Story Mode vs. Superposition Mode" for how Superposition Mode bypasses
these without ever setting them), `moveLevels: Partial<Record<string, 0 | 1 | 2 | 3>>` (Feynman's
move-leveling, §5 -- the highest tier a given move id has ever landed, missing entry means
0/never attempted; `data/materials.ts`'s
`getUnlockedMoveLevel`/`effectiveMovePower`/`feynmanLevelCost`, see
"Guardians" above -- unlike the four one-time-unlock lists just above, Superposition Mode does
*not* bypass this one, since leveling is a knowledge gate, not a currency gate),
`carriedMoveLevels: Partial<Record<string, 0 | 1 | 2 | 3>>` (which of those already-landed
tiers each move is currently *carried* at, picked from the tier row in Feynman's own pane --
`getMoveLevel`, the level everything outside that pane means; a move absent from this map is
carried at its `moveLevels` ceiling, so the map stays empty until a player uses the row, and
Superposition Mode's max-everything grant writes the ceiling only and can never overwrite a
pick made here), plus the
earlier fields covered under Registry-then-persist above. `defaultSave(superposition)`/
`persistFromRegistry()` are the two places that need touching together for any future field, and
`loadSave()`'s `{ ...defaultSave(superposition), ...saved }` spread keeps a save predating that
field compatible for free -- it just gets the default. `defaultSave` takes the slot it is
building for: a save of Superposition Mode differs in `storyScreensEnabled`, in its random
`andersonDopant` and in the finished road it begins with (see above).

**Renaming or restructuring a field that holds real progress is a different case** from adding
a new one -- the spread above can't carry an old value across to a new key on its own, and
resetting it to default would erase actual play (currency, an unlock list, stats), not just a
cheap-to-redo selection. `loadSave()`'s `MIGRATIONS` array (`data/save.ts`) handles this: each
entry patches a raw parsed save forward by one schema version (`MIGRATIONS[i]`: version `i` ->
`i+1`), run in order from whatever version the save was last written at up to
`CURRENT_SCHEMA_VERSION` (`SCHEMA_BASELINE + MIGRATIONS.length`, so appending an entry is the
only bump needed); `persistFromRegistry()` stamps that current version onto every save it
writes. A save stamped below `SCHEMA_BASELINE`, or carrying no stamp at all, is clamped up to
the baseline and replays every migration from there. The array holds
five entries. The first renames
three of Kondo's move ids (his three screening clouds) across `unlockedMoves`/`kondoActiveMove`/`moveLevels`, keeping the
moves a player bought, which one they had active and the tiers they had put into them. The second
turns the single passive per owner (`activePassiveByOwner`) into the list of the bought slots
(`activePassivesByOwner`), with the one slot its holding implied. The third fills
`storyBeatsSeen` with the worlds whose rival has fallen in any epoch and whose next world's lore
is in `worldLoreSeen`, so an older save is not told every release behind it again. The fourth
reads the mark `lastEpochCleared` as `clearedEpoch` 3. The fifth brings a save of Superposition Mode
to the state of `finishedStory()`, and `loadSave()` tells it the slot by writing `superpositionMode` into the raw save first. It keeps
the epoch of a player who has changed it (a second entry in `epochProgress`) or has stood a rival up again
(`clearedEpoch`), the rivals standing in that cleared epoch, and the unread texts of a save with
`storyScreensEnabled` on. It works on the original road, which waits in `ultraquantum.away` where the save has no
`aside` (`src/ultraquantum/oneRun.ts`) and the ultraquantum one is walked. A migration is
appended, never edited in place, once shipped -- a save could be sitting at any past version.
This is separate from `loadSave()`'s other safety nets (dropping any field whose stored value is
not the kind of value its default is, `ofTheSameShape`, so one damaged field costs that field and
not the run, with `andersonDopant` matched as nullable in both slots although a new Superposition
save is born with a crystal's name there; filtering `unlockedMoves` to ids still in `MOVES`, and `defeatedMaterials` and `discoveredMaterials` to
compounds still in the roster and setting `andersonDopant` to null when its host is not; setting
aside the oldest active passives of an owner until the rest fit the slots owned (`withinSlots`; in
Superposition Mode all of them are), since a passive may take more slots than it did when it was
equipped; resetting `playerForm`/`rival9Type` if their `type` isn't in `TYPE_LOOK`, and `playerForm` if the
roster has no crystal of its name;
and re-reading a stored `playerForm`'s `variant`/`hybridParents` off the roster entry of the
same name, so a form saved with a habit outside this version's `CrystalVariant`, or a hybrid
saved without its parents, still renders right), which guard against a *reference* going stale
inside an otherwise current-shape field -- that
can happen in any version whenever content is renamed, not just at a save-format change, so
those stay permanent and unversioned rather than living in `MIGRATIONS`.

**Gotcha: `TitleScene.loadIntoRegistry()` copies `SaveData` into the registry field-by-field,
not by looping over the object.** `defaultSave()`/`persistFromRegistry()` being updated for a
new field isn't enough on its own -- `loadIntoRegistry`'s `registry.set('<key>', save.<key>)`
calls are a third, separate hand-written list that has to gain the same new field too, or that
field silently stays `undefined` in the registry on every fresh load (a save file itself would
still have the right value, since `loadSave()`'s `{ ...defaultSave(), ...saved }` spread is
generic -- only this registry-seeding step is the hand-listed one). Caught the hard way while
wiring up `activePassivesByOwner`: `OverworldScene`/`BattleScene`
both read the *registry*, not `loadSave()` directly, so a field missing from this list reads as
permanently unset in every scene despite `data/save.ts` being fully correct.
`loadIntoRegistry(superposition)` is called both at boot and every time the mode picker
switches (so switching modes never leaves one mode's fields sitting in the registry under the
other's flag), and once more by `start()`, so that Continue resumes what the slot holds at that
moment (another tab may have written it since the screen came up); this list therefore only needs to exist in one place regardless of entry point.

**When the browser refuses the write** (blocked or full storage), `persistFromRegistry()` keeps
the serialized slot in memory (`unwritten`), and `loadSave`/`hasSave` read it in place of the
stored one for as long as the page lives. The title screen loads its slot again on every visit,
so without this a trip there would throw the session away; with it only a reload does. The copy
of the run from before it met the Ultraquantum edition (`<slot>-before-ultraquantum`, for a repair by
hand) gives its room back: `writeSlot` removes these copies one at a time, the slot's own first and
then those of the other slots, and tries the write again after each. A write is given up only when
no copy is left, and the copies are then put back.

**Starting over.** `data/save.ts`'s `clearSave(superposition)` just removes the matching
localStorage key -- `TitleScene`'s "New Game (erase save)" link (behind
`confirmNewGame`'s yes/no confirm) erases only the mode's own slot selected when the confirm
opened -- `TitleScene.popup` holds the popup while it is up, and `start()`, the SPACE
handler, both mode buttons and `confirmNewGame` itself return early on it, the same
stand-down-under-a-dialogue check HubScene's controls make on `dialogueContainer` -- then
calls `loadIntoRegistry`/`redrawContent` directly for that same mode rather than
`this.scene.restart()`, so the picker stays on the mode the player was just looking at instead
of re-running the initial-mode tiebreak (which could otherwise flip the screen to the *other*
mode right after the erase, if that one still has a save).

## How to use this file

Before touching `game/src/`, read this file (and the relevant section of
`DESIGN.md`/`STYLE.md`) instead of re-exploring the tree. If you learn something mid-task that
would have saved a file read -- an exact function name, a pattern you had to reverse-engineer,
a gotcha in how two files interact -- add it here before you forget it, in the section it best
fits. Keep entries about *structure and pattern*, not a changelog of specific past edits (that's
what git history is for).
