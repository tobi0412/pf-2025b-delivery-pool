"""Fixtures compartidas para tests del demo."""

from geoapify_routing import GeoapifyRouter


def mock_geoapify_router() -> GeoapifyRouter:
    router = GeoapifyRouter(api_key="test-key", min_interval_sec=0)

    def fake_fetch(_url: str) -> dict:
        return {
            "features": [
                {
                    "geometry": {
                        "type": "MultiLineString",
                        "coordinates": [
                            [
                                [-58.38, -34.60],
                                [-58.381, -34.601],
                                [-58.382, -34.602],
                            ],
                        ],
                    },
                    "properties": {"distance": 450.0},
                }
            ]
        }

    router._fetch = fake_fetch
    return router
