from abc import ABC, abstractmethod

from app.domain.schemas import DestinationSummary, FlightOption, HotelCandidate, ItineraryItem


class TravelProviderAdapter(ABC):
    """
    Phase 1 abstraction boundary.
    Phase 2 will swap or compose real providers behind these interfaces:
    - Flights: Duffel API / Amadeus
    - Hotels: Expedia Rapid API / Amadeus
    - Transfers: Uber Guest Rides API / deep links
    - Places & Routes: Google Places + Google Routes API
    """

    @abstractmethod
    def list_destinations(self) -> list[DestinationSummary]:
        raise NotImplementedError

    @abstractmethod
    def get_destination(self, name: str) -> DestinationSummary:
        raise NotImplementedError

    @abstractmethod
    def search_flights(self, origin: str, destination: str, travelers: int) -> list[FlightOption]:
        raise NotImplementedError

    @abstractmethod
    def search_hotels(self, destination: str) -> list[HotelCandidate]:
        raise NotImplementedError

    @abstractmethod
    def get_day_activities(self, destination: str, days: int, travelers: int) -> list[ItineraryItem]:
        raise NotImplementedError
