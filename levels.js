const LEVELS = [
  {
    name: "Calm Waters",
    objective: "One inlet, one receiver. Flip the brush contact to send current through the clear channel.",
    intro: "The delta is quiet. Start with one brush switch and a single receiver; the dim channel is a dry basin.",
    note: "The current follows the switch's lit contact. Turn S1 toward the receiver.",
    duration: 35,
    speed: 142,
    nodes: [
      { id: "in", x: 90, y: 300, type: "inlet", label: "INLET" },
      { id: "s1", x: 380, y: 300, type: "switch", label: "S1", choices: ["to-target", "to-silt"], initial: 1 },
      { id: "target", x: 850, y: 300, type: "target", label: "T1", target: 0 },
      { id: "silt", x: 600, y: 465, type: "silt", label: "DRY BASIN" }
    ],
    edges: [
      { id: "feed", from: "in", to: "s1" },
      { id: "to-target", from: "s1", to: "target" },
      { id: "to-silt", from: "s1", to: "silt", blocked: true }
    ],
    targets: 1
  },
  {
    name: "Split Channels",
    objective: "A rotor shifts the brush alignment every few seconds. Read its warning and time your flip for the upper lane.",
    intro: "A central rotor now turns the brush contacts. The upper branch leads to the receiver; the lower channel is silted.",
    note: "Rotor alignment changes the selected branch. Watch for its amber turn warning before flipping S1.",
    duration: 40,
    speed: 150,
    nodes: [
      { id: "in", x: 75, y: 310, type: "inlet", label: "INLET" },
      { id: "s1", x: 355, y: 310, type: "switch", label: "S1", choices: ["upper", "lower"], initial: 1, rotor: { period: 7.8, offset: 2.8 } },
      { id: "upper-lane", x: 570, y: 170, type: "junction", label: "UPPER LANE" },
      { id: "target", x: 875, y: 170, type: "target", label: "T1", target: 0 },
      { id: "lower-lane", x: 570, y: 450, type: "junction", label: "LOWER LANE" },
      { id: "silt", x: 875, y: 450, type: "silt", label: "SILTED" }
    ],
    edges: [
      { id: "feed", from: "in", to: "s1" },
      { id: "upper", from: "s1", to: "upper-lane", via: [485, 175] },
      { id: "upper-out", from: "upper-lane", to: "target" },
      { id: "lower", from: "s1", to: "lower-lane", via: [485, 445] },
      { id: "lower-out", from: "lower-lane", to: "silt" }
    ],
    targets: 1
  },
  {
    name: "Silted Gates",
    objective: "The side channel is permanently blocked. Time your route through the floodgate while it is open.",
    intro: "Silt has sealed the west channel. The eastern floodgate cycles open and shut; pass through during its green window.",
    note: "The floodgate is timed. The switch's lower route is permanently silted.",
    duration: 43,
    speed: 146,
    nodes: [
      { id: "in", x: 75, y: 310, type: "inlet", label: "INLET" },
      { id: "s1", x: 330, y: 310, type: "switch", label: "S1", choices: ["gate-route", "blocked-route"], initial: 1, rotor: { period: 10, offset: 0 } },
      { id: "gate-mouth", x: 585, y: 195, type: "gate-node", label: "FLOODGATE" },
      { id: "target", x: 865, y: 195, type: "target", label: "T1", target: 0 },
      { id: "silt", x: 590, y: 450, type: "silt", label: "SILTED CUT" }
    ],
    edges: [
      { id: "feed", from: "in", to: "s1" },
      { id: "gate-route", from: "s1", to: "gate-mouth", via: [455, 205], gate: { period: 8.6, open: 5.2, offset: 0 } },
      { id: "gate-out", from: "gate-mouth", to: "target" },
      { id: "blocked-route", from: "s1", to: "silt", blocked: true }
    ],
    targets: 1
  },
  {
    name: "EMP Surge",
    objective: "Route through both brush switches. EMP pulses lock the last switch you touched, so set your route before the surge.",
    intro: "A rotating commutator, a cycling floodgate, and periodic EMP surges now share the line. A pulse locks the last switch you flipped.",
    note: "EMP incoming. Set S1 and S2 early; a pulse temporarily locks your most recent switch.",
    duration: 50,
    speed: 158,
    emp: { period: 10.5, first: 4.2, lock: 4.2 },
    nodes: [
      { id: "in", x: 65, y: 310, type: "inlet", label: "INLET" },
      { id: "s1", x: 260, y: 310, type: "switch", label: "S1", choices: ["mid", "dead-a"], initial: 0 },
      { id: "dead-a", x: 430, y: 465, type: "silt", label: "DRY BASIN" },
      { id: "mid", x: 455, y: 310, type: "junction", label: "CANAL" },
      { id: "s2", x: 635, y: 310, type: "switch", label: "S2", choices: ["gate-route", "dead-b"], initial: 1, rotor: { period: 11, offset: 0 } },
      { id: "gate-mouth", x: 815, y: 180, type: "gate-node", label: "FLOODGATE" },
      { id: "target", x: 925, y: 180, type: "target", label: "T1", target: 0 },
      { id: "dead-b", x: 820, y: 450, type: "silt", label: "DRY BASIN" }
    ],
    edges: [
      { id: "feed", from: "in", to: "s1" },
      { id: "mid", from: "s1", to: "mid" },
      { id: "dead-a-edge", from: "s1", to: "dead-a", blocked: true },
      { id: "mid-out", from: "mid", to: "s2" },
      { id: "gate-route", from: "s2", to: "gate-mouth", via: [745, 185], gate: { period: 9.2, open: 5.8, offset: 0 } },
      { id: "gate-out", from: "gate-mouth", to: "target" },
      { id: "dead-b-edge", from: "s2", to: "dead-b", blocked: true }
    ],
    targets: 1
  },
  {
    name: "Delta Confluence",
    objective: "Deliver current to both receivers in sequence. Two rotors, two gates, and EMP surges leave little room for a wrong turn.",
    intro: "The full delta is live. Reach the first receiver, then route through both rotating junctions to energize the second.",
    note: "Both receivers must light. Watch rotor bars, gate windows, and the EMP lock indicator.",
    duration: 58,
    speed: 164,
    emp: { period: 12.5, first: 5.2, lock: 4.6 },
    nodes: [
      { id: "in", x: 65, y: 315, type: "inlet", label: "INLET" },
      { id: "s1", x: 250, y: 315, type: "switch", label: "S1", choices: ["to-a", "blocked"], initial: 1 },
      { id: "target-a", x: 435, y: 160, type: "target", label: "T1", target: 0 },
      { id: "silt", x: 445, y: 475, type: "silt", label: "SILTED CUT" },
      { id: "s2", x: 605, y: 160, type: "switch", label: "S2", choices: ["crossing", "dead-a"], initial: 1, rotor: { period: 12, offset: 1.2 } },
      { id: "crossing", x: 770, y: 160, type: "junction", label: "NORTH CUT" },
      { id: "dead-a", x: 770, y: 315, type: "silt", label: "DRY BASIN" },
      { id: "s3", x: 770, y: 375, type: "switch", label: "S3", choices: ["to-b", "dead-b"], initial: 0, rotor: { period: 10, offset: 5.3 } },
      { id: "target-b", x: 930, y: 445, type: "target", label: "T2", target: 1 },
      { id: "dead-b", x: 565, y: 500, type: "silt", label: "DRY BASIN" }
    ],
    edges: [
      { id: "feed", from: "in", to: "s1" },
      { id: "to-a", from: "s1", to: "target-a", via: [330, 175] },
      { id: "blocked", from: "s1", to: "silt", via: [330, 470], blocked: true },
      { id: "target-a-out", from: "target-a", to: "s2" },
      { id: "crossing", from: "s2", to: "crossing" },
      { id: "dead-a-edge", from: "s2", to: "dead-a", blocked: true },
      { id: "north-gate", from: "crossing", to: "s3", gate: { period: 9.4, open: 7.2, offset: 0 } },
      { id: "to-b", from: "s3", to: "target-b", gate: { period: 8.2, open: 5.4, offset: 4.5 } },
      { id: "dead-b-edge", from: "s3", to: "dead-b", blocked: true }
    ],
    targets: 2
  }
];
