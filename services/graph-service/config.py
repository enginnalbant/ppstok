from pydantic_settings import BaseSettings, SettingsConfigDict


class GraphSettings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    graph_db_path: str = "/data/ladybug/business_graph.lbug"
    graph_snapshot_path: str = "/data/ladybug/business_graph.snapshot.json"
    graph_host: str = "0.0.0.0"
    graph_port: int = 8020
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000,http://localhost:4200"


settings = GraphSettings()
