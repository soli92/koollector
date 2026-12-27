import { gql } from "@apollo/client";

export const CREATE_COLLECTION = gql`
  mutation CreateCollection($input: CreateCollectionInput!) {
    createCollection(input: $input) {
      id
      name
    }
  }
`;

export const PUSH_EVENTS = gql`
  mutation Push($input: PushEventsInput!) {
    pushEvents(input: $input) {
      serverCursor
      acks { eventId status reason }
    }
  }
`;

export const PULL_CHANGES = gql`
  query Pull($input: PullChangesInput!) {
    pullChanges(input: $input) {
      nextCursor
      changes {
        collectionId
        entityType
        entityId
        op
        payload
        serverTs
        serverCursor
      }
    }
  }
`;

export const SAVE_DECK = gql`
  mutation SaveDeck($input: SaveDeckInput!) {
    saveDeck(input: $input) {
      saved
      current {
        id
        data
        updatedAt
      }
    }
  }
`;

export const PULL_DECKS = gql`
  query PullDecks($since: String!) {
    pullDecks(since: $since) {
      next
      decks {
        id
        data
        updatedAt
      }
    }
  }
`;

export const SHARED_DECKS = gql`
  query SharedDecks {
    sharedDecks {
      id
      ownerName
      version
    }
  }
`;

export const SHARED_DECK = gql`
  query SharedDeck($id: String!) {
    sharedDeck(id: $id) {
      version
      data
    }
  }
`;

export const DECK_INVITE = gql`
  query DeckInvite($token: String!) {
    deckInvite(token: $token) {
      deckName
      ownerName
    }
  }
`;

export const DECK_SHARES = gql`
  query DeckShares($deckId: String!) {
    deckShares(deckId: $deckId) {
      id
      accepted
      memberName
      expiresAt
    }
  }
`;

export const CREATE_DECK_INVITE = gql`
  mutation CreateDeckInvite($deckId: String!) {
    createDeckInvite(deckId: $deckId) {
      token
      expiresAt
    }
  }
`;

export const ACCEPT_DECK_INVITE = gql`
  mutation AcceptDeckInvite($token: String!) {
    acceptDeckInvite(token: $token)
  }
`;

export const END_DECK_SHARE = gql`
  mutation EndDeckShare($id: String!) {
    endDeckShare(id: $id)
  }
`;

export const DELETE_ACCOUNT = gql`
  mutation DeleteAccount {
    deleteAccount
  }
`;

export const API_CREDENTIALS = gql`
  query ApiCredentials {
    apiCredentials {
      id
      name
      canWrite
      canReadDecks
      expiresAt
      lastUsedAt
      limitedAt
      refusedAt
    }
  }
`;

export const CREATE_API_CREDENTIAL = gql`
  mutation CreateApiCredential($name: String!, $canWrite: Boolean, $canReadDecks: Boolean) {
    createApiCredential(name: $name, canWrite: $canWrite, canReadDecks: $canReadDecks) {
      secret
    }
  }
`;

export const REVOKE_API_CREDENTIAL = gql`
  mutation RevokeApiCredential($id: String!) {
    revokeApiCredential(id: $id)
  }
`;

export const COLLECTION_HISTORY = gql`
  query CollectionHistory($before: String, $oracleId: String) {
    collectionHistory(before: $before, oracleId: $oracleId) {
      nextBefore
      changes {
        id
        cardId
        oracleId
        name
        setName
        collectorNumber
        lang
        from
        to
        at
        source
        accessName
      }
    }
  }
`;
