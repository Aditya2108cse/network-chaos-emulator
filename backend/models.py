from ipaddress import ip_address
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

Percentage = Annotated[float, Field(ge=0, le=100)]


class Config(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)
    duration: int = Field(60, ge=3, le=3600)
    pps: int = Field(1000, ge=1, le=100000)
    seed: int = Field(42, ge=0, le=4294967295)
    loss_model: Literal["bernoulli", "gilbert-elliott"] = "bernoulli"
    delay_model: Literal["gaussian", "correlated", "uniform", "exponential"] = (
        "gaussian"
    )
    latency_ms: float = Field(100, ge=0, le=3000)
    jitter_ms: float = Field(20, ge=0, le=1000)
    bandwidth_mbps: float = Field(0, ge=0, le=100000)
    loss_p: Percentage = 5
    duplicate_p: Percentage = 0
    corrupt_p: Percentage = 0
    reorder_p: Percentage = 0
    partition: bool = False
    per_flow: bool = False
    protocol: Literal["all", "udp", "icmp", "tcp"] = "all"
    port: int = Field(0, ge=0, le=65535)
    address: str = Field("", max_length=45)
    direction: Literal["both", "upload", "download"] = "both"
    download_loss_p: float = Field(-1, ge=-1, le=100)
    download_latency_ms: float = Field(-1, ge=-1, le=3000)
    download_bandwidth_mbps: float = Field(-1, ge=-1, le=100000)
    end_latency_ms: float = Field(-1, ge=-1, le=3000)
    end_bandwidth_mbps: float = Field(-1, ge=-1, le=100000)

    @field_validator("address")
    @classmethod
    def normalize(cls, v):
        if "%" in v:
            raise ValueError("scope IDs unsupported")
        return str(ip_address(v)) if v else ""

    @field_validator(
        "download_loss_p",
        "download_latency_ms",
        "download_bandwidth_mbps",
        "end_latency_ms",
        "end_bandwidth_mbps",
    )
    @classmethod
    def override(cls, v):
        if -1 < v < 0:
            raise ValueError("use -1 or nonnegative")
        return v


class Metrics(BaseModel):
    sent: int
    matched: int
    received: int
    dropped: int
    overflow: int
    duplicates: int
    corrupted: int
    reordered: int
    in_flight: int
    loss_pct: float
    processing_ms: float
    rtt_ms: float | None
    echoes: int
    throughput_mbps: float


class Snapshot(BaseModel):
    mode: Literal["simulation"]
    seed: int
    phase: Literal["baseline", "chaos", "recovery"]
    status: Literal["running", "completed", "stopped"]
    baseline: Metrics
    chaos: Metrics | None = None
    recovery: Metrics | None = None


class Experiment(BaseModel):
    id: int
    created: str
    status: Literal[
        "created", "running", "paused", "stopped", "cancelled", "failed", "completed"
    ]
    config: Config
    result: Snapshot | None
