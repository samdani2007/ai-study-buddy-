export interface SampleStudyPack {
  id: string;
  title: string;
  subject: string;
  rawText: string;
}

export const SAMPLE_STUDY_PACKS: SampleStudyPack[] = [
  {
    id: 'sample_cellular_respiration',
    title: 'Cellular Respiration & ATP Synthesis',
    subject: 'Biochemistry',
    rawText: `BIO 201 Lecture Notes — Page 1
Cellular Respiration Overview

Page 1

Cellular respiration is the catabolic pathway by which eukaryotic and prokaryotic cells oxidize organic fuel molecules, primarily glucose (C6H12O6), to generate adenosine triphosphate (ATP), the primary energy currency of the cell. The overall stoichiometric reaction is:
C6H12O6 + 6 O2 -> 6 CO2 + 6 H2O + usable chemical energy (approx. 30 to 32 ATP per glucose).

1. Glycolysis (Cytosol)
Glycolysis occurs in the cytoplasm and does not require molecular oxygen (anaerobic). A single 6-carbon glucose molecule is cleaved into two 3-carbon pyruvate molecules through ten enzyme-catalyzed steps divided into two phases:
- Energy Investment Phase: Consumes 2 ATP to phosphorylate glucose (hexokinase) and fructose-6-phosphate (phosphofructokinase-1, PFK-1). PFK-1 is the primary allosteric pacemaker enzyme of glycolysis; it is inhibited by high ATP and citrate, and activated by AMP and fructose-2,6-bisphosphate.
- Energy Payoff Phase: Produces 4 ATP via substrate-level phosphorylation and reduces 2 NAD+ to 2 NADH. Net yield per glucose: 2 pyruvate, 2 net ATP, 2 NADH.

BIO 201 Lecture Notes — Page 2
2. Pyruvate Oxidation and the Citric Acid Cycle (Mitochondrial Matrix)
In the presence of oxygen, pyruvate is transported into the mitochondrial matrix where the pyruvate dehydrogenase complex converts each 3-carbon pyruvate into a 2-carbon acetyl-CoA, releasing 1 CO2 and generating 1 NADH (2 NADH per glucose).

The Citric Acid Cycle (Krebs Cycle) oxidizes each acetyl group completely into 2 CO2 molecules. Per turn (one acetyl-CoA), the cycle yields:
- 3 NADH
- 1 FADH2
- 1 GTP (readily converted to 1 ATP via substrate-level phosphorylation)
- 2 CO2
Because each glucose yields two acetyl-CoA molecules, one glucose produces 6 NADH, 2 FADH2, 2 GTP/ATP, and 4 CO2 from the Citric Acid Cycle.

BIO 201 Lecture Notes — Page 3
3. Oxidative Phosphorylation (Inner Mitochondrial Membrane)
Oxidative phosphorylation accounts for roughly 90% of ATP synthesized during respiration and consists of two coupled processes:
- Electron Transport Chain (ETC): Complexes I through IV embedded in the inner mitochondrial membrane transfer electrons from NADH (entering at Complex I) and FADH2 (entering at Complex II, which does not pump protons) to the terminal electron acceptor, molecular oxygen (O2), forming H2O at Complex IV. Complexes I, III, and IV pump H+ protons from the matrix into the intermembrane space, establishing an electrochemical proton gradient known as the proton-motive force.
- Chemiosmosis: Protons flow back into the matrix down their electrochemical gradient through ATP synthase (F0F1 complex), driving conformational rotation that phosphorylates ADP + Pi into ATP.
- Common Exam Pitfall: Cyanide and carbon monoxide inhibit Complex IV (cytochrome c oxidase), halting the entire ETC and stopping proton pumping. Meanwhile, uncouplers such as 2,4-dinitrophenol (DNP) and UCP1 (thermogenin in brown adipose tissue) make the inner membrane leaky to protons, dissipating the proton-motive force as heat while oxygen consumption actually increases.

- 3 -`,
  },
  {
    id: 'sample_raft_consensus',
    title: 'Distributed Consensus & the Raft Protocol',
    subject: 'Distributed Systems',
    rawText: `CS 450 Distributed Systems — Page 1
Why Consensus Matters

1

Distributed systems replicate state across multiple independent machines so that a cluster can tolerate node crashes and network partitions while presenting a single coherent state machine to clients. Consensus algorithms ensure that all non-faulty replicas agree on the exact same ordered sequence of log entries.

Raft was designed by Ongaro and Ousterhout specifically to be more understandable than Paxos while providing equivalent safety and fault tolerance (surviving up to f crash failures in a cluster of 2f + 1 servers).

CS 450 Distributed Systems — Page 2
Core Raft Decomposition
Raft decomposes consensus into three relatively independent subproblems:
1. Leader Election: Time is divided into monotonically increasing logical terms. Every server starts as a Follower. If a follower receives no heartbeat (empty AppendEntries RPC) before its randomized election timeout (typically 150ms–300ms) expires, it increments its current term, transitions to Candidate, votes for itself, and sends RequestVote RPCs to peers. A candidate wins election if it receives votes from a strict majority (quorum) of servers in the cluster. Randomized timeouts prevent split votes from repeating indefinitely.
2. Log Replication: All client commands go through the Leader. The leader appends the command to its local log as a new entry (storing term, index, and command) and issues AppendEntries RPCs in parallel to followers. Once a majority of followers safely persist the entry, the entry is considered committed, and the leader applies it to its state machine and notifies followers to apply it as well.
3. Safety & Log Matching: Raft enforces the Leader Completeness property: any committed entry is guaranteed to be present in the logs of all future leaders. During RequestVote, a voter denies its vote if the candidate's log is less up-to-date than its own (comparing last log term first, then last log index).

Page 2

CS 450 Distributed Systems — Page 3
Handling Inconsistencies & Network Partitions
When a leader crashes mid-replication, followers may have divergent uncommitted tail entries. A new leader forces followers' logs to duplicate its own by decrementing nextIndex until finding the latest matching prefix (using prevLogIndex and prevLogTerm consistency checks in AppendEntries) and overwriting conflicting uncommitted entries.

Common Pitfalls:
- Split-Brain Prevention: An old leader isolated on the minority side of a network partition cannot commit new entries because it cannot reach a majority quorum (f + 1 nodes).
- Commit Rule Subtlety (Figure 8 bug): A leader must never commit log entries from a previous term merely by counting replicas; it only commits entries from its current term by counting replicas, which indirectly commits earlier entries via the Log Matching property.

3 / 3`,
  },
];
