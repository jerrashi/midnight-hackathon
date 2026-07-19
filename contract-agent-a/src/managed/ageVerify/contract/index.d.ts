import type * as __compactRuntime from '@midnight-ntwrk/compact-runtime';

export type Witnesses<PS> = {
}

export type ImpureCircuits<PS> = {
  enroll(context: __compactRuntime.CircuitContext<PS>,
         isOver18_0: boolean,
         pubkeyHash_0: Uint8Array): __compactRuntime.CircuitResults<PS, Uint8Array>;
  checkCommitment(context: __compactRuntime.CircuitContext<PS>,
                  commitmentId_0: Uint8Array,
                  pubkeyHash_0: Uint8Array): __compactRuntime.CircuitResults<PS, { isOver18: boolean,
                                                                                   valid: boolean
                                                                                 }>;
}

export type ProvableCircuits<PS> = {
  enroll(context: __compactRuntime.CircuitContext<PS>,
         isOver18_0: boolean,
         pubkeyHash_0: Uint8Array): __compactRuntime.CircuitResults<PS, Uint8Array>;
  checkCommitment(context: __compactRuntime.CircuitContext<PS>,
                  commitmentId_0: Uint8Array,
                  pubkeyHash_0: Uint8Array): __compactRuntime.CircuitResults<PS, { isOver18: boolean,
                                                                                   valid: boolean
                                                                                 }>;
}

export type PureCircuits = {
}

export type Circuits<PS> = {
  enroll(context: __compactRuntime.CircuitContext<PS>,
         isOver18_0: boolean,
         pubkeyHash_0: Uint8Array): __compactRuntime.CircuitResults<PS, Uint8Array>;
  checkCommitment(context: __compactRuntime.CircuitContext<PS>,
                  commitmentId_0: Uint8Array,
                  pubkeyHash_0: Uint8Array): __compactRuntime.CircuitResults<PS, { isOver18: boolean,
                                                                                   valid: boolean
                                                                                 }>;
}

export type Ledger = {
  commitments: {
    isEmpty(): boolean;
    size(): bigint;
    member(key_0: Uint8Array): boolean;
    lookup(key_0: Uint8Array): { isOver18: boolean, pubkeyHash: Uint8Array };
    [Symbol.iterator](): Iterator<[Uint8Array, { isOver18: boolean, pubkeyHash: Uint8Array }]>
  };
}

export type ContractReferenceLocations = any;

export declare const contractReferenceLocations : ContractReferenceLocations;

export declare class Contract<PS = any, W extends Witnesses<PS> = Witnesses<PS>> {
  witnesses: W;
  circuits: Circuits<PS>;
  impureCircuits: ImpureCircuits<PS>;
  provableCircuits: ProvableCircuits<PS>;
  constructor(witnesses: W);
  initialState(context: __compactRuntime.ConstructorContext<PS>): __compactRuntime.ConstructorResult<PS>;
}

export declare function ledger(state: __compactRuntime.StateValue | __compactRuntime.ChargedState): Ledger;
export declare const pureCircuits: PureCircuits;
