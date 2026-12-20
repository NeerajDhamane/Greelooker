from typing import Literal
from pydantic import BaseModel, Field, ConfigDict, model_validator

Room = Literal['bedroom','living_room','balcony','office','kitchen','bathroom']
Light = Literal['low','medium','bright','direct']
Size = Literal['small','medium','large']
Humidity = Literal['low','medium','high']


class StrictModel(BaseModel):
    model_config = ConfigDict(extra='forbid', strict=True)


class Answers(StrictModel):
    room: Room
    floor: int = Field(ge=0, le=100)
    sun: Light
    size: Size
    area: Literal['window','corner','centre','balcony_edge','desk','bathroom_shelf']
    city: Literal['mumbai','delhi','bangalore','chennai','kolkata','pune','other']


class Candidate(StrictModel):
    id: int = Field(gt=0)
    light_requirement: Light | None = None
    size_category: Size | None = None
    humidity_preference: Humidity | None = None
    care_level: Humidity | None = None
    wind_tolerant: bool | None = None
    suitable_rooms: list[Room] | None = Field(default=None, max_length=6)
    source_url: str | None = Field(default=None, max_length=500)
    source_digest: str | None = Field(default=None, pattern=r'^[a-f0-9]{64}$')

    @model_validator(mode='after')
    def complete_profile(self):
        if self.light_requirement is not None:
            if any(value is None for value in (self.size_category,self.humidity_preference,self.care_level,self.wind_tolerant,self.suitable_rooms)):
                raise ValueError('Incomplete curated candidate')
        elif not self.source_url or not self.source_digest:
            raise ValueError('Source URL required')
        return self


class PredictRequest(StrictModel):
    answers: Answers
    candidates: list[Candidate] = Field(min_length=1,max_length=1500)
    limit: int = Field(default=50,ge=1,le=50)
    use_feedback: bool = True

    @model_validator(mode='after')
    def unique_ids(self):
        if len({candidate.id for candidate in self.candidates}) != len(self.candidates):
            raise ValueError('Candidate IDs must be unique')
        return self


class SearchRequest(StrictModel):
    query: str = Field(min_length=1,max_length=500)
    limit: int = Field(default=5,ge=1,le=10)


class CareRequest(StrictModel):
    query: str = Field(min_length=1,max_length=500)
    field: Literal['sun_requirement','water_requirement']
