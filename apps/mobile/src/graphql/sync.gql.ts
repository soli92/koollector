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
