CREATE TABLE overview_days (
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  date TEXT NOT NULL CHECK(length(date)=10),
  revision INTEGER NOT NULL,
  data TEXT NOT NULL CHECK(json_valid(data)),
  PRIMARY KEY(user_id,date)
);
INSERT INTO schema_version VALUES(5);
